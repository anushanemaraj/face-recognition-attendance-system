# Face Recognition Attendance Management System

A cloud-based attendance management system built using Python, Flask, OpenCV, and SQLite. The application uses LBPH face recognition to automate employee attendance and is containerized using Docker for deployment on AWS EC2.

## Features

- Face Recognition using OpenCV (LBPH)
- Employee Registration
- Automatic Attendance Marking
- Admin Dashboard
- Attendance Analytics
- PDF & CSV Report Generation
- Dockerized Application
- AWS EC2 Deployment

## Tech Stack

- Python
- Flask
- OpenCV
- SQLite
- Docker
- AWS EC2
- Git & GitHub

## Project Structure

```
backend/
database/
dataset/
frontend/
reports/
main.py
requirements.txt
Dockerfile
```

## Installation

```bash
git clone https://github.com/anushanemaraj/face-recognition-attendance-system.git

cd face-recognition-attendance-system

pip install -r requirements.txt

python main.py
```

## Docker

Build the Docker image:

```bash
docker build -t face-attendance .
```

Run the container:

```bash
docker run -p 5000:5000 face-attendance
```

## Future Improvements

- User Authentication
- Cloud Database
- Kubernetes Deployment
- CI/CD Pipeline
- Email Notifications
