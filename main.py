from flask import Flask, render_template, request, jsonify, redirect, url_for, session, send_file
from reports.generate_csv import generate_csv_report
from reports.generate_pdf import generate_pdf_report
import traceback
import os
import base64
import cv2
import numpy as np
import shutil

from database.database import (
    create_tables,
    add_employee,
    get_employee,
    get_all_employees,
    get_attendance,
    update_employee,
    delete_employee,
    reset_database,
)
from backend.analytics import (
    attendance_summary,
    attendance_report_today,
)
from backend.attendance_logic import mark_attendance_by_employee_id
from backend.face_detection import detect_faces, extract_single_face
from backend.face_recognition import load_dataset, recognize_face

# --------------------------------------------------
# Flask setup
# --------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.join(BASE_DIR, "dataset")

# Fixed static_folder and template_folder to serve assets correctly
app = Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR, "frontend"),
    static_folder=os.path.join(BASE_DIR, "frontend"),
    static_url_path=""
)

app.secret_key = "face_attendance_secret_key"

# Ensure dataset directory exists
os.makedirs(DATASET_PATH, exist_ok=True)

# --------------------------------------------------
# App startup
# --------------------------------------------------
create_tables()


def decode_base64_image(image_data):
    if not image_data or not isinstance(image_data, str):
        return None

    if "," in image_data:
        image_data = image_data.split(",", 1)[1]

    try:
        image_bytes = base64.b64decode(image_data)
        np_arr = np.frombuffer(image_bytes, np.uint8)
        frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        return frame
    except Exception as e:
        print(f"[ERROR] Failed to decode base64 image: {e}")
        return None


# --------------------------------------------------
# Page routes
# --------------------------------------------------
@app.route("/")
def home():
    return render_template("login.html")


@app.route("/login.html")
def login_page():
    return render_template("login.html")


@app.route("/admin_dashboard.html")
def admin_dashboard():
    return render_template("admin_dashboard.html")


@app.route("/employee_dashboard.html")
def employee_dashboard():
    return render_template("employee_dashboard.html")


# --------------------------------------------------
# Login / Logout
# --------------------------------------------------
@app.route("/login", methods=["POST"])
def login():
    role = request.form.get("role", "").strip().lower()
    employee_id = request.form.get("employee_id", "").strip().upper()

    if role == "admin":
        session.clear()
        session["role"] = "admin"
        return redirect(url_for("admin_dashboard"))

    elif role == "employee":
        if not employee_id:
            return jsonify({
                "success": False,
                "message": "employee_id is required for employee login"
            }), 400

        emp = get_employee(employee_id)
        if not emp:
            return jsonify({
                "success": False,
                "message": "Employee not found"
            }), 404

        session.clear()
        session["role"] = "employee"
        session["employee_id"] = emp["employee_id"]

        return redirect(url_for("employee_dashboard"))

    else:
        return jsonify({
            "success": False,
            "message": "Invalid role selected"
        }), 400


@app.route("/logout", methods=["GET"])
def logout():
    session.clear()
    return redirect(url_for("login_page"))


# --------------------------------------------------
# API: Current logged-in user
# --------------------------------------------------
@app.route("/api/me", methods=["GET"])
def api_me():
    try:
        role = session.get("role")
        employee_id = session.get("employee_id")

        if role == "admin":
            return jsonify({
                "success": True,
                "data": {
                    "role": "admin"
                }
            })

        if role == "employee" and employee_id:
            emp = get_employee(employee_id)

            if not emp:
                return jsonify({
                    "success": False,
                    "message": "Logged-in employee not found"
                }), 404

            return jsonify({
                "success": True,
                "data": {
                    "role": "employee",
                    "id": emp["id"],
                    "employee_id": emp["employee_id"],
                    "name": emp["name"],
                    "department": emp["department"],
                    "email": emp["email"],
                    "phone": emp["phone"],
                    "created_at": emp["created_at"]
                }
            })

        return jsonify({
            "success": False,
            "message": "Not logged in"
        }), 401

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Dashboard summary
# --------------------------------------------------
@app.route("/api/summary", methods=["GET"])
def api_summary():
    try:
        summary = attendance_summary()
        return jsonify({
            "success": True,
            "data": summary
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: All employees
# --------------------------------------------------
@app.route("/api/employees", methods=["GET"])
def api_employees():
    try:
        employees = get_all_employees()

        data = []
        for emp in employees:
            data.append({
                "id": emp["id"],
                "employee_id": emp["employee_id"],
                "name": emp["name"],
                "department": emp["department"],
                "email": emp["email"],
                "phone": emp["phone"],
                "created_at": emp["created_at"]
            })

        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Add employee
# --------------------------------------------------
@app.route("/api/employees", methods=["POST"])
def api_add_employee():
    try:
        body = request.get_json(silent=True) or {}

        name = body.get("name", "").strip()
        employee_id = body.get("employee_id", "").strip().upper()
        department = body.get("department", "").strip()
        email = body.get("email", "").strip()
        phone = body.get("phone", "").strip()

        print(f"[DEBUG] Adding employee: {employee_id} ({name})")

        if not name or not employee_id or not department:
            return jsonify({
                "success": False,
                "message": "name, employee_id, and department are required"
            }), 400

        new_id = add_employee(name, employee_id, department, email, phone)

        if new_id is None:
            return jsonify({
                "success": False,
                "message": "Employee ID already exists or could not be added"
            }), 400

        return jsonify({
            "success": True,
            "message": "Employee added successfully",
            "id": new_id
        })
    except Exception as e:
        print(f"[ERROR] Add employee failed: {e}")
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Search one employee by employee code
# --------------------------------------------------
@app.route("/api/employee/<employee_code>", methods=["GET"])
def api_get_employee(employee_code):
    try:
        emp = get_employee(employee_code)

        if not emp:
            return jsonify({
                "success": False,
                "message": "Employee not found"
            }), 404

        return jsonify({
            "success": True,
            "data": {
                "id": emp["id"],
                "employee_id": emp["employee_id"],
                "name": emp["name"],
                "department": emp["department"],
                "email": emp["email"],
                "phone": emp["phone"],
                "created_at": emp["created_at"]
            }
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Attendance records
# --------------------------------------------------
@app.route("/api/attendance", methods=["GET"])
def api_attendance():
    try:
        employee_id = request.args.get("employee_id")
        from_date = request.args.get("from_date")
        to_date = request.args.get("to_date")

        records = get_attendance(
            employee_id=employee_id,
            from_date=from_date,
            to_date=to_date
        )

        data = []
        for row in records:
            data.append({
                "name": row["name"],
                "employee_id": row["employee_id"],
                "department": row["department"],
                "date": row["date"],
                "login_time": row["login_time"],
                "logout_time": row["logout_time"],
                "status": row["status"]
            })

        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Employee attendance history
# --------------------------------------------------
@app.route("/api/attendance/<employee_code>", methods=["GET"])
def api_employee_attendance(employee_code):
    try:
        records = get_attendance(employee_id=employee_code)

        data = []
        for row in records:
            data.append({
                "name": row["name"],
                "employee_id": row["employee_id"],
                "department": row["department"],
                "date": row["date"],
                "login_time": row["login_time"],
                "logout_time": row["logout_time"],
                "status": row["status"]
            })

        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Mark attendance
# --------------------------------------------------
@app.route("/api/mark-attendance", methods=["POST"])
def api_mark_attendance():
    try:
        if session.get("role") != "employee":
            return jsonify({
                "success": False,
                "message": "Only logged-in employees can mark attendance"
            }), 403

        session_employee_id = session.get("employee_id", "").strip().upper()
        print(f"[DEBUG] Mark Attendance attempt for session ID: {session_employee_id}")

        body = request.get_json(silent=True) or {}
        image_data = body.get("image")

        if not image_data:
            return jsonify({
                "success": False,
                "message": "Live camera image is required"
            }), 400

        frame = decode_base64_image(image_data)
        if frame is None:
            return jsonify({
                "success": False,
                "message": "Invalid image data"
            }), 400

        # Load dataset/train recognizer if not already loaded
        if not load_dataset():
            print("[ERROR] Face model training failed or no dataset found")
            return jsonify({
                "success": False,
                "message": "Face model is not trained yet. Please register faces first."
            }), 500

        recognized_employee_id = recognize_face(frame)
        print(f"[DEBUG] Recognition result: {recognized_employee_id}")

        if recognized_employee_id == "Unknown":
            return jsonify({
                "success": False,
                "message": "Face not recognized. Please ensure you are in good lighting."
            }), 401

        if recognized_employee_id != session_employee_id:
            print(f"[WARNING] Face mismatch: Recognized {recognized_employee_id} but session is {session_employee_id}")
            return jsonify({
                "success": False,
                "message": "Face does not match logged-in employee"
            }), 403

        result = mark_attendance_by_employee_id(recognized_employee_id)
        print(f"[DEBUG] Attendance marking result: {result}")
        return jsonify(result)

    except Exception as e:
        traceback.print_exc()
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Save multiple face images
# --------------------------------------------------
@app.route("/api/save-face", methods=["POST"])
def api_save_face():
    try:
        print("[DEBUG] /api/save-face hit")
        body = request.get_json(silent=True) or {}

        employee_id = body.get("employee_id", "").strip().upper()
        images = body.get("images", [])

        print(f"[DEBUG] Received employee_id: {employee_id}, images count: {len(images)}")

        if not employee_id:
            return jsonify({
                "success": False,
                "message": "employee_id is required"
            }), 400

        if not images or not isinstance(images, list):
            return jsonify({
                "success": False,
                "message": "images array is required"
            }), 400

        emp = get_employee(employee_id)
        if not emp:
            print(f"[ERROR] Employee {employee_id} not found in DB")
            return jsonify({
                "success": False,
                "message": "Employee not found in database. Register employee first."
            }), 404

        # Use absolute path for dataset folder
        save_dir = os.path.join(DATASET_PATH, employee_id)
        print(f"[DEBUG] Target save directory: {save_dir}")
        
        # Clear old images before saving new ones
        if os.path.exists(save_dir):
            shutil.rmtree(save_dir)
            print(f"[DEBUG] Cleared old dataset for {employee_id}")
            
        os.makedirs(save_dir, exist_ok=True)

        saved_files = []
        invalid_count = 0

        for index, image_data in enumerate(images, start=1):
            frame = decode_base64_image(image_data)
            if frame is None:
                print(f"[DEBUG] Image {index} failed: Invalid base64 data")
                invalid_count += 1
                continue

            # Extract face (includes grayscale, resize 200x200, and equalization)
            face = extract_single_face(frame)
            if face is None:
                print(f"[DEBUG] Image {index} failed: No face detected or multiple faces issue")
                invalid_count += 1
                continue

            file_path = os.path.join(save_dir, f"img{index}.jpg")
            cv2.imwrite(file_path, face)
            saved_files.append(file_path)
            print(f"[DEBUG] Image {index} saved successfully: {file_path}")

        print(f"[DEBUG] Total saved: {len(saved_files)}, Total invalid: {invalid_count}")

        if not saved_files:
            return jsonify({
                "success": False,
                "message": "No valid face detected in provided images"
            }), 400

        # Retrain model after saving
        load_dataset()

        return jsonify({
            "success": True,
            "message": f"{len(saved_files)} face images saved successfully",
            "files": saved_files,
            "invalid_images": invalid_count
        })

    except Exception as e:
        traceback.print_exc()
        print(f"[ERROR] Save face failed: {e}")
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Today's report preview
# --------------------------------------------------
@app.route("/api/report/today", methods=["GET"])
def api_report_today():
    try:
        data = attendance_report_today()
        return jsonify({
            "success": True,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# Report generation routes
# --------------------------------------------------
@app.route("/api/report/pdf", methods=["GET"])
def api_report_pdf():
    try:
        employee_id = request.args.get("employee_id")
        from_date = request.args.get("from_date")
        to_date = request.args.get("to_date")

        output_path = os.path.join(BASE_DIR, "reports", "attendance_report.pdf")
        pdf_file = generate_pdf_report(
            output_path=output_path,
            employee_id=employee_id,
            from_date=from_date,
            to_date=to_date
        )

        return send_file(
            pdf_file,
            as_attachment=True,
            download_name="attendance_report.pdf",
            mimetype="application/pdf"
        )

    except Exception as e:
        traceback.print_exc()
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


@app.route("/api/report/csv", methods=["GET"])
def api_report_csv():
    try:
        employee_id = request.args.get("employee_id")
        from_date = request.args.get("from_date")
        to_date = request.args.get("to_date")

        output_path = os.path.join(BASE_DIR, "reports", "attendance_report.csv")
        generate_csv_report(
            output_path=output_path,
            employee_id=employee_id,
            from_date=from_date,
            to_date=to_date
        )

        return send_file(
            output_path,
            as_attachment=True,
            download_name="attendance_report.csv",
            mimetype="text/csv"
        )

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Update employee
# --------------------------------------------------
@app.route("/api/employees/<employee_code>", methods=["PUT"])
def api_update_employee(employee_code):
    try:
        body = request.get_json(silent=True) or {}

        name = body.get("name", "").strip()
        department = body.get("department", "").strip()
        email = body.get("email", "").strip()
        phone = body.get("phone", "").strip()

        if not name or not department:
            return jsonify({
                "success": False,
                "message": "name and department are required"
            }), 400

        ok = update_employee(employee_code, name, department, email, phone)

        if not ok:
            return jsonify({
                "success": False,
                "message": "Employee not found or could not be updated"
            }), 404

        return jsonify({
            "success": True,
            "message": "Employee updated successfully"
        })

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Delete employee
# --------------------------------------------------
@app.route("/api/employees/<employee_code>", methods=["DELETE"])
def api_delete_employee(employee_code):
    try:
        ok = delete_employee(employee_code)

        if not ok:
            return jsonify({
                "success": False,
                "message": "Employee not found or could not be deleted"
            }), 404

        return jsonify({
            "success": True,
            "message": "Employee deleted successfully"
        })

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# API: Reset system
# --------------------------------------------------
@app.route("/api/reset-system", methods=["POST"])
def api_reset_system():
    try:
        body = request.get_json(silent=True) or {}
        clear_dataset = body.get("clear_dataset", False)

        reset_database(clear_dataset)

        return jsonify({
            "success": True,
            "message": "System reset successful"
        })

    except Exception as e:
        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# --------------------------------------------------
# Run app
# --------------------------------------------------
if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False
    )