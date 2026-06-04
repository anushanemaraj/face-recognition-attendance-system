import os
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from database.database import get_attendance


def generate_pdf_report(output_path="reports/attendance_report.pdf", employee_id=None, from_date=None, to_date=None):
    records = get_attendance(
        employee_id=employee_id,
        from_date=from_date,
        to_date=to_date
    )

    folder = os.path.dirname(output_path)
    if folder:
        os.makedirs(folder, exist_ok=True)

    doc = SimpleDocTemplate(output_path, pagesize=landscape(A4))
    elements = []
    styles = getSampleStyleSheet()

    elements.append(Paragraph("Attendance Report", styles["Title"]))
    elements.append(Spacer(1, 12))

    table_data = [[
        "Employee ID",
        "Name",
        "Department",
        "Date",
        "Login Time",
        "Logout Time",
        "Status"
    ]]

    if not records:
        table_data.append(["-", "No records found", "-", "-", "-", "-", "-"])
    else:
        for row in records:
            table_data.append([
                row["employee_id"],
                row["name"],
                row["department"],
                str(row["date"]),
                row["login_time"] if row["login_time"] else "-",
                row["logout_time"] if row["logout_time"] else "-",
                row["status"]
            ])

    table = Table(table_data, repeatRows=1)

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563eb")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.whitesmoke, colors.HexColor("#f8fafc")]),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 10),
        ("TOPPADDING", (0, 0), (-1, 0), 10),
    ]))

    elements.append(table)
    doc.build(elements)

    return output_path