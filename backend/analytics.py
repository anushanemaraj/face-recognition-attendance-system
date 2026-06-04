from datetime import datetime
from database.database import get_connection


def get_total_employees():
    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT COUNT(*) AS total FROM employees")
        row = cursor.fetchone()
        return row["total"] if row else 0
    finally:
        conn.close()


def get_present_today():
    conn = get_connection()
    cursor = conn.cursor()
    today = datetime.now().strftime("%Y-%m-%d")

    try:
        cursor.execute(
            """
            SELECT
                e.employee_id,
                e.name,
                e.department,
                a.date,
                a.login_time,
                a.logout_time,
                a.status
            FROM attendance a
            JOIN employees e ON e.id = a.employee_ref
            WHERE a.date = ? AND a.status = 'Present'
            """,
            (today,)
        )
        return cursor.fetchall()
    finally:
        conn.close()


def get_absent_today():
    conn = get_connection()
    cursor = conn.cursor()
    today = datetime.now().strftime("%Y-%m-%d")

    try:
        cursor.execute(
            """
            SELECT employee_ref
            FROM attendance
            WHERE date = ? AND status = 'Present'
            """,
            (today,)
        )
        present_rows = cursor.fetchall()
        present_ids = [row["employee_ref"] for row in present_rows]

        if present_ids:
            placeholders = ",".join("?" * len(present_ids))
            query = f"""
                SELECT id, employee_id, name, department
                FROM employees
                WHERE id NOT IN ({placeholders})
            """
            cursor.execute(query, present_ids)
        else:
            cursor.execute(
                """
                SELECT id, employee_id, name, department
                FROM employees
                """
            )

        return cursor.fetchall()
    finally:
        conn.close()


def attendance_summary():
    total = get_total_employees()
    present = get_present_today()
    absent = get_absent_today()

    present_count = len(present)
    absent_count = len(absent)

    percentage = 0.0
    if total > 0:
        percentage = round((present_count / total) * 100, 2)

    return {
        "total_employees": total,
        "present": present_count,
        "absent": absent_count,
        "attendance_percentage": percentage
    }


def attendance_report_today():
    conn = get_connection()
    cursor = conn.cursor()
    today = datetime.now().strftime("%Y-%m-%d")

    try:
        cursor.execute(
            """
            SELECT
                e.employee_id,
                e.name,
                e.department,
                a.date,
                a.login_time,
                a.logout_time,
                a.status
            FROM attendance a
            JOIN employees e ON e.id = a.employee_ref
            WHERE a.date = ?
            ORDER BY e.name
            """,
            (today,)
        )
        rows = cursor.fetchall()

        report = []
        for row in rows:
            report.append({
                "Employee_ID": row["employee_id"],
                "Name": row["name"],
                "Department": row["department"],
                "Date": row["date"],
                "Login_Time": row["login_time"],
                "Logout_Time": row["logout_time"],
                "Status": row["status"]
            })

        return report
    finally:
        conn.close()