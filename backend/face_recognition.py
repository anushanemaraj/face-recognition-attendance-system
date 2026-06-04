import cv2
import os
import numpy as np
from backend.face_detection import extract_single_face

# Use absolute path for dataset to avoid confusion
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASET_PATH = os.path.join(BASE_DIR, "dataset")

labels = {}
faces = []
ids = []

# Ensure opencv-contrib-python is used for LBPH
try:
    recognizer = cv2.face.LBPHFaceRecognizer_create()
except AttributeError:
    print("[ERROR] LBPHFaceRecognizer not found. Please install opencv-contrib-python")
    raise Exception("LBPHFaceRecognizer not found. Please install opencv-contrib-python")


def load_dataset():
    global labels, faces, ids

    labels = {}
    faces = []
    ids = []

    if not os.path.exists(DATASET_PATH):
        print(f"[ERROR] Dataset path not found: {DATASET_PATH}")
        return False

    label_id = 0

    for person in os.listdir(DATASET_PATH):
        person_path = os.path.join(DATASET_PATH, person)

        if not os.path.isdir(person_path):
            continue

        labels[label_id] = person.strip().upper()
        sample_count = 0

        for img in os.listdir(person_path):
            img_path = os.path.join(person_path, img)

            # Read as grayscale
            image = cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)
            if image is None:
                continue

            try:
                # Preprocessing: resize(200,200) + equalization
                image = cv2.resize(image, (200, 200))
                image = cv2.equalizeHist(image)
            except Exception as e:
                print(f"[DEBUG] Skipping {img_path}: {e}")
                continue

            faces.append(image)
            ids.append(label_id)
            sample_count += 1

        print(f"[DEBUG] Loaded {sample_count} samples for {person}")
        label_id += 1

    print(f"[DEBUG] Total trained faces: {len(faces)}")
    print(f"[DEBUG] Labels mapping: {labels}")

    if len(faces) > 0:
        recognizer.train(faces, np.array(ids))
        return True

    return False


def recognize_face(frame):
    if len(faces) == 0:
        print("[DEBUG] No trained faces available")
        return "Unknown"

    # For live attendance, detect and extract a single face from live frame
    face = extract_single_face(frame)
    if face is None:
        print("[DEBUG] No valid face extracted from live frame")
        return "Unknown"

    try:
        # Preprocessing matches training exactly
        face = cv2.resize(face, (200, 200))
        face = cv2.equalizeHist(face)
    except Exception as e:
        print(f"[ERROR] Preprocessing failed in recognize_face: {e}")
        return "Unknown"

    id_, confidence = recognizer.predict(face)
    print(f"[DEBUG] Predicted ID: {id_} (Emp: {labels.get(id_, 'Unknown')}), Confidence: {confidence}")

    # LBPH: lower confidence is better. Stricter threshold around 60-70.
    if confidence < 70:
        return labels.get(id_, "Unknown")

    print(f"[DEBUG] Face rejected: Confidence ({confidence}) too high")
    return "Unknown"
