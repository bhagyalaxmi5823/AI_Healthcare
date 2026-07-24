from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from . import models, database
from .ai_service import assess_risk_level, chat_response

# Always recreate tables fresh (safe because we delete DB on restart)
models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(title="AI Health Companion")


# ── DB Dependency ─────────────────────────────────
def get_db():
    db = database.SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ── Pydantic Schemas ──────────────────────────────
class PatientCreate(BaseModel):
    name: str
    age: int
    contact: str
    symptoms: str
    medical_history: str

class PatientUpdate(BaseModel):
    risk_level: str

class DoctorAssign(BaseModel):
    doctor_name: str

class MedicationCreate(BaseModel):
    medicine_name: str
    dosage: str
    schedule: str

class ChatMessage(BaseModel):
    message: str


# ── Patient Endpoints ─────────────────────────────
@app.post("/api/patients")
def create_patient(patient: PatientCreate, db: Session = Depends(get_db)):
    risk = assess_risk_level(patient.symptoms, patient.medical_history)
    patient_data = patient.model_dump() if hasattr(patient, "model_dump") else patient.dict()
    patient_data["risk_level"] = risk
    db_patient = models.Patient(**patient_data)
    db.add(db_patient)
    db.commit()
    db.refresh(db_patient)

    # Auto-notify if High Risk
    if risk == "High Risk":
        notif = models.Notification(
            patient_id=db_patient.id,
            patient_name=db_patient.name,
            message=f"ALERT: {db_patient.name} has been flagged as HIGH RISK. A doctor will be assigned shortly.",
            notification_type="alert"
        )
        db.add(notif)
        db.commit()

    return db_patient


@app.get("/api/patients")
def get_patients(db: Session = Depends(get_db)):
    return db.query(models.Patient).all()


@app.put("/api/patients/{patient_id}")
def update_patient(patient_id: int, patient_update: PatientUpdate, db: Session = Depends(get_db)):
    db_patient = db.query(models.Patient).filter(models.Patient.id == patient_id).first()
    if not db_patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    db_patient.risk_level = patient_update.risk_level
    db.commit()
    db.refresh(db_patient)
    return db_patient


# ── Doctor Assignment (High Risk only) ───────────
@app.put("/api/patients/{patient_id}/doctor")
def assign_doctor(patient_id: int, assignment: DoctorAssign, db: Session = Depends(get_db)):
    db_patient = db.query(models.Patient).filter(models.Patient.id == patient_id).first()
    if not db_patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    if db_patient.risk_level != "High Risk":
        raise HTTPException(
            status_code=400,
            detail="Doctor can only be assigned to High Risk patients."
        )
    db_patient.assigned_doctor = assignment.doctor_name
    db.commit()

    # Notification: appointment reminder
    notif = models.Notification(
        patient_id=db_patient.id,
        patient_name=db_patient.name,
        message=(
            f"Dear {db_patient.name}, Dr. {assignment.doctor_name} has been assigned to your case. "
            "Please visit the hospital for your consultation and follow-up check-up as scheduled."
        ),
        notification_type="appointment"
    )
    db.add(notif)
    db.commit()
    return {"status": "assigned", "doctor": assignment.doctor_name}


# ── Medication Endpoints ──────────────────────────
@app.post("/api/patients/{patient_id}/medications")
def add_medication(patient_id: int, med: MedicationCreate, db: Session = Depends(get_db)):
    db_patient = db.query(models.Patient).filter(models.Patient.id == patient_id).first()
    if not db_patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    med_data = med.model_dump() if hasattr(med, "model_dump") else med.dict()
    db_med = models.Medication(patient_id=patient_id, **med_data)
    db.add(db_med)
    db.commit()
    db.refresh(db_med)

    # Notification: medication reminder
    notif = models.Notification(
        patient_id=patient_id,
        patient_name=db_patient.name,
        message=(
            f"Medication Reminder for {db_patient.name}: Please take "
            f"{med.medicine_name} ({med.dosage}) as per schedule: {med.schedule}. "
            "Do not skip doses. Contact your doctor if you experience side effects."
        ),
        notification_type="medication"
    )
    db.add(notif)
    db.commit()
    return db_med


@app.get("/api/patients/{patient_id}/medications")
def get_medications(patient_id: int, db: Session = Depends(get_db)):
    return db.query(models.Medication).filter(models.Medication.patient_id == patient_id).all()


# ── Notification Endpoints ────────────────────────
@app.get("/api/notifications")
def get_notifications(db: Session = Depends(get_db)):
    return db.query(models.Notification).order_by(models.Notification.created_at.desc()).all()

@app.put("/api/notifications/{notif_id}/read")
def mark_read(notif_id: int, db: Session = Depends(get_db)):
    notif = db.query(models.Notification).filter(models.Notification.id == notif_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"status": "ok"}

@app.put("/api/notifications/read-all")
def mark_all_read(db: Session = Depends(get_db)):
    db.query(models.Notification).update({"is_read": True})
    db.commit()
    return {"status": "ok"}


# ── Chatbot Endpoint ──────────────────────────────
@app.post("/api/chat")
def chat(chat_msg: ChatMessage):
    reply = chat_response(chat_msg.message)
    return {"response": reply}


# ── Static Frontend (MUST be last) ────────────────
app.mount("/", StaticFiles(directory="frontend", html=True), name="static")
