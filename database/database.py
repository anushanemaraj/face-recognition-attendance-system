"""
================================================================
  Face Recognition Attendance System
  Module  : Database Layer
  File    : database/database.py
================================================================
"""

import sqlite3
import os
import shutil
from datetime import date, datetime
from typing import Optional


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "attendance.db")


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def create_tables() -> None:
    conn = get_connection()
    try:
        cursor = conn.cursor()

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS employees (
                id          INTEGER  PRIMARY KEY AUTOINCREMENT,
                name        TEXT     NOT NULL,
                employee_id TEXT     NOT NULL UNIQUE,
                department  TEXT     NOT NULL,
                email       TEXT,
                phone       TEXT,
                created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS attendance (
                id           INTEGER PRIMARY KEY AUTOINCREMENT,
                employee_ref INTEGER NOT NULL,
                date         TEXT    NOT NULL,
                login_time   TEXT,
                logout_time  TEXT,
                status       TEXT    NOT NULL DEFAULT 'Absent'
                                     CHECK(status IN ('Present', 'Absent')),
                FOREIGN KEY (employee_ref)
                    REFERENCES employees(id)
                    ON DELETE CASCADE
            );
        """)

        cursor.execute("PRAGMA table_info(employees);")
        existing_columns = [row["name"] for row in cursor.fetchall()]

        if "email" not in existing_columns:
            cursor.execute("ALTER TABLE employees ADD COLUMN email TEXT;")

        if "phone" not in existing_columns:
            cursor.execute("ALTER TABLE employees ADD COLUMN phone TEXT;")

        conn.commit()

    finally:
        conn.close()


def add_employee(
    name: str,
    employee_id: str,
    department: str,
    email: str = "",
    phone: str = ""
) -> Optional[int]:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO employees (name, employee_id, department, email, phone)
            VALUES (?, ?, ?, ?, ?);
            """,
            (
                name.strip(),
                employee_id.strip().upper(),
                department.strip(),
                email.strip(),
                phone.strip()
            )
        )
        conn.commit()
        return cursor.lastrowid

    except sqlite3.IntegrityError:
        return None

    finally:
        conn.close()


def get_employee(employee_id: str) -> Optional[sqlite3.Row]:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM employees WHERE employee_id = ?;",
            (employee_id.strip().upper(),)
        )
        return cursor.fetchone()

    finally:
        conn.close()


def get_all_employees() -> list:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM employees ORDER BY name;")
        return cursor.fetchall()

    finally:
        conn.close()


def mark_login(employee_id: str) -> bool:
    employee = get_employee(employee_id)
    if not employee:
        return False

    today = date.today().isoformat()
    login_time = datetime.now().strftime("%H:%M:%S")
    emp_ref = employee["id"]

    conn = get_connection()
    try:
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT id, login_time
            FROM attendance
            WHERE employee_ref = ? AND date = ?;
            """,
            (emp_ref, today)
        )
        existing = cursor.fetchone()

        if existing is None:
            cursor.execute(
                """
                INSERT INTO attendance (employee_ref, date, login_time, status)
                VALUES (?, ?, ?, 'Present');
                """,
                (emp_ref, today, login_time)
            )

        elif existing["login_time"] is None:
            cursor.execute(
                """
                UPDATE attendance
                SET login_time = ?, status = 'Present'
                WHERE id = ?;
                """,
                (login_time, existing["id"])
            )

        conn.commit()
        return True

    finally:
        conn.close()


def mark_logout(employee_id: str) -> bool:
    employee = get_employee(employee_id)
    if not employee:
        return False

    today = date.today().isoformat()
    logout_time = datetime.now().strftime("%H:%M:%S")
    emp_ref = employee["id"]

    conn = get_connection()
    try:
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT id, login_time, logout_time
            FROM attendance
            WHERE employee_ref = ? AND date = ?;
            """,
            (emp_ref, today)
        )
        existing = cursor.fetchone()

        if existing is None:
            return False

        if existing["login_time"] is None:
            return False

        if existing["logout_time"] is not None:
            return True

        cursor.execute(
            """
            UPDATE attendance
            SET logout_time = ?
            WHERE id = ?;
            """,
            (logout_time, existing["id"])
        )
        conn.commit()
        return True

    finally:
        conn.close()


def get_attendance(
    employee_id: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
) -> list:
    conn = get_connection()
    try:
        cursor = conn.cursor()

        query = """
            SELECT
                e.name,
                e.employee_id,
                e.department,
                a.date,
                a.login_time,
                a.logout_time,
                a.status
            FROM attendance a
            JOIN employees e ON e.id = a.employee_ref
            WHERE 1=1
        """
        params = []

        if employee_id:
            query += " AND e.employee_id = ?"
            params.append(employee_id.strip().upper())

        if from_date:
            query += " AND a.date >= ?"
            params.append(from_date)

        if to_date:
            query += " AND a.date <= ?"
            params.append(to_date)

        query += " ORDER BY a.date DESC, e.name ASC;"

        cursor.execute(query, params)
        return cursor.fetchall()

    finally:
        conn.close()


def update_employee(
    employee_id: str,
    name: str,
    department: str,
    email: str = "",
    phone: str = ""
) -> bool:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE employees
            SET name = ?, department = ?, email = ?, phone = ?
            WHERE employee_id = ?;
            """,
            (
                name.strip(),
                department.strip(),
                email.strip(),
                phone.strip(),
                employee_id.strip().upper()
            )
        )
        conn.commit()
        return cursor.rowcount > 0

    finally:
        conn.close()


def delete_employee(employee_id: str) -> bool:
    conn = get_connection()
    try:
        employee_id = employee_id.strip().upper()

        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM employees WHERE employee_id = ?;",
            (employee_id,)
        )
        conn.commit()

        deleted = cursor.rowcount > 0

        dataset_dir = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "dataset",
            employee_id
        )

        if os.path.exists(dataset_dir):
            shutil.rmtree(dataset_dir)

        return deleted

    finally:
        conn.close()


def reset_database(clear_dataset: bool = False) -> None:
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("DROP TABLE IF EXISTS attendance;")
        cursor.execute("DROP TABLE IF EXISTS employees;")
        conn.commit()

    finally:
        conn.close()

    create_tables()

    if clear_dataset:
        dataset_root = os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "dataset"
        )

        if os.path.exists(dataset_root):
            for item in os.listdir(dataset_root):
                item_path = os.path.join(dataset_root, item)

                if os.path.isdir(item_path):
                    shutil.rmtree(item_path)
                else:
                    os.remove(item_path)