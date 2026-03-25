"""
Root entrypoint — handles both the API server and the docking pipeline.
This dual-purpose entrypoint is essential for PyInstaller packaging.
"""

import sys
import multiprocessing
import uvicorn
from app.main import app
from app.docking.pipeline import main as pipeline_main

if __name__ == "__main__":
    # Necesario para que multiprocessing funcione correctamente en Windows con PyInstaller
    multiprocessing.freeze_support()

    # Si se pasa el flag --pipeline, ejecutamos el script de docking
    if len(sys.argv) > 1 and sys.argv[1] == "--pipeline":
        # Eliminamos el flag de los argumentos para que argparse en pipeline.py no explote
        sys.argv.pop(1)
        pipeline_main()
    else:
        # De lo contrario, lanzamos el servidor API
        # Nota: reload=True no es compatible con el objeto app directo o en entornos congelados
        is_dev = not getattr(sys, "frozen", False)
        
        if is_dev:
            uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
        else:
            uvicorn.run(app, host="0.0.0.0", port=8000)
