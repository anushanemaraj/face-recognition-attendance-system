import csv
import os
from database.database import get_attendance


def generate_csv_report(output_path="reports/attendance_report.csv", employee_id=None, from_date=None, to_date=None):

    records = get_attendance(
        employee_id=employee_id,
        from_date=from_date,
        to_date=to_date
    )

    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    with open(output_path, "w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)

        writer.writerow([
            "Employee ID",
            "Name",
            "Department",
            "Date",
            "Login Time",
            "Logout Time",
            "Status"
        ])

        for row in records:
            writer.writerow([
                row["employee_id"],
                row["name"],
                row["department"],
                row["date"],
                row["login_time"] or "",
                row["logout_time"] or "",
                row["status"]
            ])

    return output_path