#!/usr/bin/env python3
"""
vina_parallel.py — Pipeline completo de docking molecular con AutoDock Vina.

Flujo:
  1. Separa ligands.sdf en archivos .sdf individuales  (ligands/<name>.sdf)
  2. Convierte cada .sdf → .pdbqt con meeko              (ligands/<name>.pdbqt)
  3. Para cada par proteína × ligando:
       a. Genera la configuración del grid box
       b. Ejecuta vina N veces (parámetro 'times')
       c. Extrae el mejor resultado y lo copia a results/bests/
"""

import sys

sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")
import re
import shutil
import subprocess
import argparse
import textwrap

from pathlib import Path
from concurrent.futures import ProcessPoolExecutor, as_completed

# ═══════════════════════════════════════════════════════════════════════════════
#  PARÁMETROS POR DEFECTO
# ═══════════════════════════════════════════════════════════════════════════════
DEFAULTS = {
    "times": 1000,
    "margin": 1,
    "num_modes": 30,
    "exhaustiveness": 10,
    "energy_range": 3,
    "cpu_per_job": 8,
    "parallel_jobs": 4,
}

CONTAINER_IMAGE = "vina:latest"
CONTAINER_ENGINE = "podman"  # podman o docker


# ═══════════════════════════════════════════════════════════════════════════════
#  UTILIDADES DE CONTENEDOR
# ═══════════════════════════════════════════════════════════════════════════════
def container_run(cmd: str | list[str], work_dir: Path) -> subprocess.CompletedProcess:
    """
    Ejecuta un comando dentro del contenedor montando work_dir en /work.
    Acepta tanto un string (se pasa a bash -c) como una lista de argumentos.
    """
    if isinstance(cmd, list):
        inner = ["bash", "-c", " ".join(cmd)]
    else:
        inner = ["bash", "-c", cmd]

    full_cmd = [
        CONTAINER_ENGINE,
        "run",
        "--rm",
        "-v",
        f"{work_dir.resolve()}:/work",
        "-w",
        "/work",
        CONTAINER_IMAGE,
        *inner,
    ]
    return subprocess.run(full_cmd, capture_output=True, text=True)


def container_python(script: str, work_dir: Path) -> subprocess.CompletedProcess:
    """
    Ejecuta un bloque Python dentro del contenedor.
    El script se escribe en un archivo temporal /work/_tmp_script.py para evitar
    los problemas de escapado de 'python3 -c "..."'.
    """
    script_file = work_dir / "_tmp_script.py"
    script_file.write_text(textwrap.dedent(script), encoding="utf-8")
    try:
        return container_run("python3 _tmp_script.py", work_dir)
    finally:
        script_file.unlink(missing_ok=True)


# ═══════════════════════════════════════════════════════════════════════════════
#  1.  SEPARAR  ligands.sdf  →  archivos individuales .sdf
# ═══════════════════════════════════════════════════════════════════════════════
def split_sdf(sdf_path: Path, output_dir: Path) -> list[Path]:
    """
    Lee un archivo .sdf multi-molécula y escribe un .sdf por cada molécula.
    Usa PUBCHEM_SUBSTANCE_ID como nombre de archivo si está disponible.
    """
    output_dir.mkdir(parents=True, exist_ok=True)

    molecules: list[tuple[str, str]] = []
    current_lines: list[str] = []
    mol_name: str | None = None
    substance_id: str | None = None
    reading_sid = False

    with open(sdf_path) as fh:
        for line in fh:
            current_lines.append(line)

            if len(current_lines) == 1:
                candidate = line.strip()
                if candidate:
                    mol_name = candidate

            if "> <PUBCHEM_SUBSTANCE_ID>" in line:
                reading_sid = True
                continue
            if reading_sid:
                if sid_val := line.strip():
                    substance_id = sid_val
                reading_sid = False

            if line.strip() == "$$$$":
                name = substance_id or mol_name or f"molecule_{len(molecules) + 1}"
                name = re.sub(r"[^\w\-.]", "_", name)
                molecules.append((name, "".join(current_lines)))
                current_lines, mol_name, substance_id, reading_sid = (
                    [],
                    None,
                    None,
                    False,
                )

    created: list[Path] = []
    for name, block in molecules:
        out = output_dir / f"{name}.sdf"
        out.write_text(block)
        created.append(out)
        print(f"  ✓ {out.name}")

    return created


# ═══════════════════════════════════════════════════════════════════════════════
#  2a.  CONVERTIR  .pdb → .pdbqt  (proteína, meeko)
# ═══════════════════════════════════════════════════════════════════════════════
def pdb_to_pdbqt(pdb_file: Path) -> Path:
    """Convierte un .pdb de proteína a .pdbqt usando mk_prepare_receptor.py."""
    pdbqt_file = pdb_file.with_suffix(".pdbqt")
    if pdbqt_file.exists():
        print(f"  ✓ {pdbqt_file.name} ya existe, omitiendo conversión.")
        return pdbqt_file

    result = container_run(
        f"mk_prepare_receptor.py --read_pdb {pdb_file.name} -p {pdbqt_file.name}",
        pdb_file.parent,
    )
    if result.returncode != 0 or not pdbqt_file.exists():
        raise RuntimeError(
            f"Conversión de proteína falló para {pdb_file.name}:\n{result.stderr}"
        )

    print(f"  ✓ {pdb_file.name} → {pdbqt_file.name}")
    return pdbqt_file


# ═══════════════════════════════════════════════════════════════════════════════
#  2b.  CONVERTIR  .sdf → .pdbqt  (ligando, meeko + RDKit)
# ═══════════════════════════════════════════════════════════════════════════════
# Script Python que se ejecutará DENTRO del contenedor para agregar Hs y
# generar la conformación 3D. Se define aquí como constante para claridad.
_ADD_HYDROGENS_SCRIPT = """\
# -*- coding: utf-8 -*-
from rdkit import Chem
from rdkit.Chem import AllChem

SDF_IN  = "{sdf_in}"
SDF_OUT = "{sdf_out}"


def largest_fragment(mol):
    \"\"\"
    Si la molécula tiene múltiples fragmentos (sales, contraiones, solventes),
    devuelve solo el fragmento con más átomos pesados.
    meeko exige exactamente 1 fragmento; sin esto falla con:
      'RDKit molecule has N fragments. Must have 1.'
    \"\"\"
    frags = Chem.GetMolFrags(mol, asMols=True, sanitizeFrags=True)
    return max(frags, key=lambda m: m.GetNumHeavyAtoms())


suppl = Chem.SDMolSupplier(SDF_IN, removeHs=False)
writer = Chem.SDWriter(SDF_OUT)

for mol in suppl:
    if mol is None:
        continue
    mol = largest_fragment(mol)
    mol_h = Chem.AddHs(mol)
    AllChem.EmbedMolecule(mol_h, AllChem.ETKDGv3())
    AllChem.MMFFOptimizeMolecule(mol_h)
    writer.write(mol_h)

writer.close()
"""


def sdf_to_pdbqt(sdf_file: Path) -> Path:
    """
    Convierte un .sdf a .pdbqt:
      1. Agrega hidrógenos explícitos + conformación 3D (RDKit, en contenedor)
      2. Convierte con mk_prepare_ligand.py (meeko, en contenedor)
    """
    pdbqt_file = sdf_file.with_suffix(".pdbqt")
    sdf_h = sdf_file.with_name(sdf_file.stem + "_h.sdf")
    work_dir = sdf_file.parent

    # Paso 1: Agregar Hs con RDKit (script limpio, sin escapado)
    script = _ADD_HYDROGENS_SCRIPT.format(
        sdf_in=sdf_file.name,
        sdf_out=sdf_h.name,
    )
    result = container_python(script, work_dir)
    if result.returncode != 0:
        raise RuntimeError(f"RDKit AddHs falló para {sdf_file.name}:\n{result.stderr}")

    # Paso 2: Convertir con meeko
    result = container_run(
        f"mk_prepare_ligand.py -i {sdf_h.name} -o {pdbqt_file.name} "
        f"--charge_model gasteiger --rename_atoms",
        work_dir,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"mk_prepare_ligand.py falló para {sdf_file.name}:\n{result.stderr}"
        )

    print(f"  ✓ {sdf_file.name} → {pdbqt_file.name}")
    return pdbqt_file


# ═══════════════════════════════════════════════════════════════════════════════
#  3.  GRID BOX
# ═══════════════════════════════════════════════════════════════════════════════
def _read_coords(pdbqt_file: Path) -> tuple[list[float], list[float], list[float]]:
    """Extrae coordenadas x/y/z de un .pdb o .pdbqt (líneas ATOM / HETATM)."""
    xs, ys, zs = [], [], []
    with open(pdbqt_file) as fh:
        for line in fh:
            if line.startswith(("ATOM", "HETATM")):
                try:
                    xs.append(float(line[30:38]))
                    ys.append(float(line[38:46]))
                    zs.append(float(line[46:54]))
                except ValueError:
                    continue
    return xs, ys, zs


def generate_grid_box(
    protein_file: Path,
    output_conf: Path,
    margin: float,
    num_modes: int,
    energy_range: float,
    exhaustiveness: int,
) -> None:
    """Genera el archivo .conf con el grid box para Vina."""
    xs, ys, zs = _read_coords(protein_file)
    if not xs:
        raise ValueError(f"No se encontraron coordenadas en {protein_file}")

    def center(vals: list[float]) -> float:
        return round(sum(vals) / len(vals), 3)

    def size(vals: list[float]) -> float:
        return round(max(vals) - min(vals) + margin, 3)

    conf = "\n".join(
        [
            f"center_x = {center(xs)}",
            f"center_y = {center(ys)}",
            f"center_z = {center(zs)}",
            "",
            f"size_x = {size(xs)}",
            f"size_y = {size(ys)}",
            f"size_z = {size(zs)}",
            "",
            f"num_modes      = {num_modes}",
            f"energy_range   = {energy_range}",
            f"exhaustiveness = {exhaustiveness}",
        ]
    )
    output_conf.write_text(conf + "\n")
    print(f"  ✓ Grid box → {output_conf.name}")


# ═══════════════════════════════════════════════════════════════════════════════
#  4.  DOCKING  (un par proteína-ligando)
# ═══════════════════════════════════════════════════════════════════════════════
def _extract_best_score(pdbqt_file: Path) -> float | None:
    """
    Extrae el score de afinidad de la pose #1 en un .pdbqt de salida de Vina.
    Vina escribe líneas como:
      REMARK VINA RESULT:   -8.5      0.000      0.000
    La primera de estas en el archivo corresponde a la mejor pose.
    """
    with open(pdbqt_file) as fh:
        for line in fh:
            if line.startswith("REMARK VINA RESULT:"):
                try:
                    return float(line.split()[3])
                except (IndexError, ValueError):
                    continue
    return None


def run_docking(
    protein_pdbqt: Path,
    ligand_pdbqt: Path,
    results_dir: Path,
    times: int,
    margin: float,
    num_modes: int,
    energy_range: float,
    exhaustiveness: int,
    cpu_per_job: int,
) -> None:
    """Ejecuta el docking completo de un par proteína-ligando."""
    complex_name = f"{protein_pdbqt.stem}-{ligand_pdbqt.stem}"
    complex_dir = results_dir / complex_name
    complex_dir.mkdir(parents=True, exist_ok=True)

    # Copiar inputs
    shutil.copy2(protein_pdbqt, complex_dir / protein_pdbqt.name)
    shutil.copy2(ligand_pdbqt, complex_dir / ligand_pdbqt.name)

    # Grid box
    conf_file = complex_dir / f"{complex_name}.conf"
    generate_grid_box(
        protein_file=protein_pdbqt,
        output_conf=conf_file,
        margin=margin,
        num_modes=num_modes,
        energy_range=energy_range,
        exhaustiveness=exhaustiveness,
    )

    # Docking N veces
    for i in range(1, times + 1):
        out_name = f"{complex_name}-{i}.pdbqt"
        vina_cmd = (
            f"vina "
            f"--receptor {protein_pdbqt.name} "
            f"--ligand {ligand_pdbqt.name} "
            f"--config {complex_name}.conf "
            f"--out {out_name} "
            f"--cpu {cpu_per_job} "
            f"--exhaustiveness {exhaustiveness}"
        )
        print(f"  [{complex_name}] Docking {i}/{times} …")
        result = container_run(vina_cmd, complex_dir)
        if result.returncode != 0:
            print(
                f"  ✗ [{complex_name}] Docking {i} falló:\n{result.stderr}",
                file=sys.stderr,
            )

    # Extraer mejor resultado usando REMARK VINA RESULT (robusto)
    scored: list[tuple[Path, float]] = []
    for pdbqt in complex_dir.glob(f"{complex_name}-*.pdbqt"):
        score = _extract_best_score(pdbqt)
        if score is not None:
            scored.append((pdbqt, score))

    if not scored:
        print(f"  ⚠ [{complex_name}] No se encontraron scores.", file=sys.stderr)
        return

    scored.sort(key=lambda t: t[1])
    best_file, best_score = scored[0]

    # Log de todos los scores
    log_lines = "\n".join(f"{p.name}  {s}" for p, s in scored)
    (complex_dir / f"best_{complex_name}.log").write_text(log_lines + "\n")

    # Copiar mejor pose a bests/
    bests_dir = results_dir / "bests"
    bests_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(best_file, bests_dir / best_file.name)

    print(f"  ★ [{complex_name}] Mejor: {best_file.name} ({best_score:.3f} kcal/mol)")


# ═══════════════════════════════════════════════════════════════════════════════
#  5.  MAIN
# ═══════════════════════════════════════════════════════════════════════════════
def main() -> None:
    global CONTAINER_ENGINE, CONTAINER_IMAGE

    parser = argparse.ArgumentParser(
        description="Pipeline de docking molecular con AutoDock Vina.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    parser.add_argument("--times", type=int, default=DEFAULTS["times"])
    parser.add_argument("--margin", type=float, default=DEFAULTS["margin"])
    parser.add_argument("--num-modes", type=int, default=DEFAULTS["num_modes"])
    parser.add_argument(
        "--exhaustiveness", type=int, default=DEFAULTS["exhaustiveness"]
    )
    parser.add_argument("--energy-range", type=float, default=DEFAULTS["energy_range"])
    parser.add_argument("--cpu-per-job", type=int, default=DEFAULTS["cpu_per_job"])
    parser.add_argument("--parallel-jobs", type=int, default=DEFAULTS["parallel_jobs"])
    parser.add_argument("--container-engine", type=str, default=CONTAINER_ENGINE)
    parser.add_argument("--container-image", type=str, default=CONTAINER_IMAGE)
    parser.add_argument("--ligands-sdf", type=str, default="ligands/ligands.sdf")
    parser.add_argument("--proteins-dir", type=str, default="proteins")
    parser.add_argument("--ligands-dir", type=str, default="ligands")
    parser.add_argument("--results-dir", type=str, default="results")
    args = parser.parse_args()

    # Actualizamos las globales con los valores recibidos
    CONTAINER_ENGINE = args.container_engine
    CONTAINER_IMAGE = args.container_image

    base = Path.cwd()
    ligands_sdf = base / args.ligands_sdf
    proteins_dir = base / args.proteins_dir
    ligands_dir = base / args.ligands_dir
    results_dir = base / args.results_dir

    # Validaciones
    if not ligands_sdf.exists():
        sys.exit(f"Error: No se encontró {ligands_sdf}")

    protein_files = sorted(
        proteins_dir.glob("*.pdbqt") if proteins_dir.exists() else []
    ) + sorted(proteins_dir.glob("*.pdb") if proteins_dir.exists() else [])
    if not protein_files:
        sys.exit(
            f"Error: No se encontraron proteínas (.pdb / .pdbqt) en {proteins_dir}"
        )

    if args.exhaustiveness < 2:
        sys.exit("Error: exhaustiveness debe ser > 1.")

    # ── Paso 1: Separar SDF ──────────────────────────────────────────────────
    print("\n══════════════════════════════════════════════════")
    print("  PASO 1 → Separando ligands.sdf")
    print("══════════════════════════════════════════════════")
    sdf_files = split_sdf(ligands_sdf, ligands_dir)
    if not sdf_files:
        sys.exit("Error: No se encontraron moléculas en el archivo SDF.")

    # ── Paso 2: Convertir SDF → PDBQT ───────────────────────────────────────
    print("\n══════════════════════════════════════════════════")
    print("  PASO 2 → Convirtiendo .sdf → .pdbqt (meeko)")
    print("══════════════════════════════════════════════════")
    ligand_pdbqts: list[Path] = []
    for sdf in sdf_files:
        try:
            ligand_pdbqts.append(sdf_to_pdbqt(sdf))
        except RuntimeError as e:
            print(f"  ⚠ Omitiendo {sdf.name}: {e}", file=sys.stderr)

    if not ligand_pdbqts:
        sys.exit("Error: Ningún ligando se convirtió correctamente.")

    # ── Paso 3: Preparar proteínas ───────────────────────────────────────────
    print("\n══════════════════════════════════════════════════")
    print("  PASO 3 → Preparando proteínas")
    print("══════════════════════════════════════════════════")
    protein_pdbqts: list[Path] = []
    for pf in protein_files:
        if pf.suffix == ".pdbqt":
            protein_pdbqts.append(pf)
        else:
            try:
                protein_pdbqts.append(pdb_to_pdbqt(pf))
            except RuntimeError as e:
                print(f"  ⚠ Omitiendo {pf.name}: {e}", file=sys.stderr)

    if not protein_pdbqts:
        sys.exit("Error: Ninguna proteína se preparó correctamente.")

    # ── Paso 4: Docking paralelo ─────────────────────────────────────────────
    print("\n══════════════════════════════════════════════════")
    print("  PASO 4 → Ejecutando docking paralelo")
    print("══════════════════════════════════════════════════")
    print(f"  Proteínas        : {len(protein_pdbqts)}")
    print(f"  Ligandos         : {len(ligand_pdbqts)}")
    print(f"  Repeticiones     : {args.times}")
    print(f"  Trabajos paralelos: {args.parallel_jobs}")

    results_dir.mkdir(parents=True, exist_ok=True)
    (results_dir / "bests").mkdir(parents=True, exist_ok=True)

    pairs = [(p, l) for p in protein_pdbqts for l in ligand_pdbqts]

    with ProcessPoolExecutor(max_workers=args.parallel_jobs) as executor:
        futures = {
            executor.submit(
                run_docking,
                protein_pdbqt=prot,
                ligand_pdbqt=lig,
                results_dir=results_dir,
                times=args.times,
                margin=args.margin,
                num_modes=args.num_modes,
                energy_range=args.energy_range,
                exhaustiveness=args.exhaustiveness,
                cpu_per_job=args.cpu_per_job,
            ): f"{prot.stem}-{lig.stem}"
            for prot, lig in pairs
        }
        for future in as_completed(futures):
            name = futures[future]
            try:
                future.result()
                print(f"\n  ✓ Completado: {name}")
            except Exception as e:
                print(f"\n  ✗ Falló: {name} → {e}", file=sys.stderr)

    print("\n══════════════════════════════════════════════════")
