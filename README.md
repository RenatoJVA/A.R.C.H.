# ARCH | Automated Receptor–Compound Handling

![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-lightgrey)

**ARCH** is a high-performance desktop application designed to automate and simplify **Molecular Docking** workflows. It combines a modern graphical interface with a powerful Python backend to orchestrate ligand preparation and massive simulation execution using **AutoDock Vina**.

## 🚀 Key Features

*   **Intuitive Interface:** Drag and drop for proteins (`.pdb`, `.pdbqt`) and ligand libraries (`.sdf`).
*   **Automated Pipeline:**
    *   Automatic splitting of multi-molecule SDF files.
    *   Ligand conversion and preparation using **RDKit** (hydrogen addition, 3D generation) and **Meeko**.
    *   Automatic receptor preparation.
*   **Containerized Execution:** Ensures scientific reproducibility by running the docking engine in isolated environments (**Docker** or **Podman**).
*   **Parallel Processing:** CPU usage optimization through concurrent execution of multiple docking jobs.
*   **Organized Results:** Automatic extraction of best poses and affinity reports (kcal/mol).

## 🛠️ Technologies

The project is built upon a robust and modern architecture:

*   **Frontend:** React + TypeScript + Vite + Tailwind CSS.
*   **Core:** Electron (for desktop integration).
*   **Backend:** Python (FastAPI, Subprocess).
*   **Bioinformatics:**
    *   AutoDock Vina (Docking Engine).
    *   Meeko (Receptor/Ligand Preparation).
    *   RDKit (Cheminformatics).

## 📋 System Requirements

To execute the docking backend, a container engine is required:

1.  **Docker** or **Podman** (installed and in PATH).
2.  Vina container image (default: `vina:latest`).

## 📄 Citation

If you use ARCH in your research or academic work, please cite the project as follows:

### Text Format
> ARCH Developers (2026). ARCH: Automated Receptor–Compound Handling [Software]. Available at: [https://github.com/RenatoJVA/ARCH.git](https://github.com/RenatoJVA/ARCH.git)

### BibTeX
For LaTeX/BibTeX users:

```bibtex
@software{arch_docking_2026,
  author = {Renato and Collaborators},
  title = {{ARCH}: Automated Receptor–Compound Handling},
  year = {2026},
  version = {1.0.0},
  url = {https://github.com/RenatoJVA/ARCH.git},
  note = {Molecular Docking Pipeline Application}
}
```

*Note: Please also cite **AutoDock Vina** (Eberhardt et al., 2021) and **Meeko** if you publish results obtained with this tool.*

## ⚖️ License

This project is distributed under the **MIT** License. See the `LICENSE` file for details.
