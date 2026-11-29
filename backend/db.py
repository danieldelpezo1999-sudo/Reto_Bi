"""Conexión a PostgreSQL. Los datos de acceso se leen del archivo .env."""
import os
from pathlib import Path

import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

# El .env está en la raíz del repositorio
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def conectar():
    return psycopg2.connect(
        host=os.getenv("PGHOST", "localhost"),
        port=int(os.getenv("PGPORT", "5433")),
        dbname=os.getenv("PGDATABASE", "bi_database"),
        user=os.getenv("PGUSER", "bi_user"),
        password=os.getenv("PGPASSWORD"),
        connect_timeout=5,
    )


def consultar(sql, params=None):
    """Ejecuta una consulta de solo lectura y devuelve una lista de diccionarios."""
    con = conectar()
    try:
        with con.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, params or {})
            return [dict(f) for f in cur.fetchall()]
    finally:
        con.close()
