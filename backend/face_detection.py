import cv2
import os

# Load Haar Cascade face detector
face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)

# Check if cascade loaded properly
if face_cascade.empty():
    raise Exception("Error loading Haar Cascade face detector")


# Detect faces in a frame
def detect_faces(frame):
    if frame is None:
        return []
        
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

    # Improved Haar Cascade parameters for reliability
    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=4,
        minSize=(50, 50)
    )

    print(f"[DEBUG] Faces detected: {len(faces)}")
    return faces


# Extract only one face from frame (select largest if multiple)
def extract_single_face(frame):
    faces = detect_faces(frame)

    if len(faces) == 0:
        print("[DEBUG] No faces detected in frame")
        return None

    # If multiple faces detected → choose the largest one (likely the closest person)
    if len(faces) > 1:
        print(f"[DEBUG] Multiple faces ({len(faces)}) detected. Selecting the largest one.")
        # Sort by area (w * h) and pick the largest
        faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)

    x, y, w, h = faces[0]

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    face = gray[y:y+h, x:x+w]

    # Preprocessing: resize(200,200) + equalization
    face = cv2.resize(face, (200, 200))
    face = cv2.equalizeHist(face)

    return face
