import time
import os

try:
    from openai import OpenAI
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
    OPENAI_AVAILABLE = bool(os.environ.get("OPENAI_API_KEY"))
except Exception:
    OPENAI_AVAILABLE = False

def assess_risk_level(symptoms: str, medical_history: str) -> str:
    """
    Simulates an AI Agent NLP classification model to triage patients.
    In a production app, this would use a generative AI API like Gemini to process the text.
    """
    symptoms = symptoms.lower()
    history = medical_history.lower()
    
    high_risk_keywords = ["chest pain", "breathing", "shortness of breath", "unconscious", "stroke", "severe", "heart"]
    medium_risk_keywords = ["fever", "pain", "vomiting", "dizzy", "fracture", "cut", "infection", "headache"]
    
    # Simulate API processing delay
    time.sleep(1)
    
    for kw in high_risk_keywords:
        if kw in symptoms or kw in history:
            return "High Risk"
            
    for kw in medium_risk_keywords:
        if kw in symptoms or kw in history:
            return "Medium Risk"
            
    return "Low Risk"

def chat_response(message: str) -> str:
    """
    Handles chatbot messages using OpenAI if available.
    """
    if OPENAI_AVAILABLE:
        try:
            response = client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=[
                    {"role": "system", "content": "You are a helpful medical AI assistant for a health companion app. You can answer basic medical questions but always advise consulting a real doctor."},
                    {"role": "user", "content": message}
                ]
            )
            return response.choices[0].message.content
        except Exception as e:
            return f"Error contacting OpenAI: {str(e)}"
    else:
        time.sleep(1)
        return f"I received your message: '{message}'. (Note: OpenAI API key is missing from environment variables, so I'm running in simulation mode)."
