from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import pandas as pd
import datetime

# --- AI and Image Libraries ---
from ultralytics import YOLO
import cv2
import numpy as np

print("--- 🧠 AI Model Server (server.py) ---")

app = Flask(__name__)
CORS(app) 

# --- 1. Load Location AI ---
# CRITICAL CHANGE: Load model AND the feature list
model_filename = 'safety_model.joblib'
try:
    # Model is now saved as a tuple (model, model_features_list)
    model, model_features = joblib.load(model_filename)
    print(f"✅ Successfully loaded LOCATION model with {len(model_features)} features.")
except Exception as e:
    print(f"🚨 CRITICAL ERROR: Could not load {model_filename}. Please run model_trainer.py first! {e}")
    # Defaulting to an empty list to prevent crashes if file is missing
    model_features = []


# --- 2. Load Visual AI (YOLO) ---
print("   Loading Computer Vision model (YOLO)...")
try:
    cv_model = YOLO('yolov8n.pt') 
    print("✅ Successfully loaded Computer Vision model.")
except Exception as e:
    print(f"🚨 CRITICAL ERROR: Could not load YOLO model. {e}")


# --- 3. API ENDPOINT 1 (Location Risk) - UPDATED FOR WEATHER ---
@app.route('/predict', methods=['POST'])
def predict_risk():
    print("\n...Received a LOCATION prediction request...")
    data = request.json
    try:
        # Create a dictionary for the new input (all feature columns initialized to 0)
        # We use model_features here to ensure we have every column the model was trained on
        input_dict = {feature: [0] for feature in model_features}

        # 1. Set the numerical values
        input_dict['latitude'] = [float(data['lat'])]
        input_dict['longitude'] = [float(data['lon'])]
        input_dict['time_hour'] = [int(data['time_hour'])]

        # 2. Set the categorical values (Day of Week and Weather)
        # Note: 'day_of_week' is assumed to be encoded as 'day_of_week_Tuesday', etc.
        day_key = f"day_of_week_{data['day_of_week']}"
        weather_key = f"weather_condition_{data['weather_desc']}"
        
        # Check if these encoded features exist in the model's feature list before setting to 1
        if day_key in input_dict:
            input_dict[day_key] = [1]
        
        if weather_key in input_dict:
            input_dict[weather_key] = [1]
            
        # 3. Create DataFrame and predict
        input_df = pd.DataFrame.from_dict(input_dict)
        prediction = model.predict(input_df)
        
        print(f"   Model features used: Weather={data['weather_desc']}, Day={data['day_of_week']}")
        print(f"   Model prediction: {prediction[0]}")
        return jsonify({'risk_level': prediction[0]})
        
    except Exception as e:
        print(f"🚨 ERROR in predict_risk: {e}")
        return jsonify({'error': f"Location prediction failed. Ensure model_trainer.py was run. Error: {e}"}), 400


# --- 4. API ENDPOINT 2 (REAL 3-Factor Visual AI) ---
@app.route('/analyze', methods=['POST'])
def analyze_image():
    print("\n...Received a REAL 3-Factor VISUAL AI request...")
    if 'image' not in request.files:
        return jsonify({'error': 'No image file provided'}), 400

    image_file = request.files['image']
    print(f"   Processing image: {image_file.filename}")

    try:
        # 1. Read the image from the request
        filestr = image_file.read()
        npimg = np.fromstring(filestr, np.uint8)
        img = cv2.imdecode(npimg, cv2.IMREAD_COLOR)

        # --- Task 1: Analyze Crowd & Activity (YOLO) ---
        print("   Running YOLO analysis (Task 1)...")
        results = cv_model(img, verbose=False)

        person_count = 0
        vehicle_count = 0

        # YOLO Class IDs for COCO dataset: 0=person, 2=car, 3=motorcycle, 5=bus, 7=truck
        VEHICLE_CLASSES = [2, 3, 5, 7] 

        for r in results:
            for box in r.boxes:
                cls_id = int(box.cls)
                if cls_id == 0: 
                    person_count += 1
                elif cls_id in VEHICLE_CLASSES:
                    vehicle_count += 1

        print(f"   YOLO found {person_count} person(s) and {vehicle_count} vehicle(s).")

        # --- Task 2: Analyze Lighting (OpenCV) ---
        print("   Running Brightness analysis (Task 2)...")
        gray_img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        brightness = np.mean(gray_img)
        print(f"   Image brightness: {brightness:.2f} (out of 255)")

        # --- Task 3: Combine Results into a Risk Score ---
        features = []
        risk_score = 0 # Max score is 3 (Highest Risk)

        # Factor A: Lighting (2 points max)
        if brightness < 80: 
            features.append("Low Lighting")
            risk_score += 2 
        else:
            features.append("Good Lighting")

        # Factor B: Crowd (1 point max)
        if person_count < 2: 
            features.append(f"Empty Area ({person_count} People)")
            risk_score += 1 
        elif person_count < 5: 
            features.append(f"Low Crowd ({person_count} People)")
        else:
            features.append(f"Crowded Area ({person_count} People)")

        # Factor C: Activity/Infrastructure (1 point max)
        if vehicle_count < 1:
            features.append("No Vehicle Activity")
            # This factor is weighted slightly less than lighting or people
            risk_score += 1 
        else:
            features.append(f"Vehicle Activity ({vehicle_count} Vehicles)")

        # --- Final Risk Level based on Score (Max Score: 4) ---
        if risk_score >= 3: 
            final_risk = "High Risk"
        elif risk_score >= 1: 
            final_risk = "Medium Risk"
        else: # 0 points (Good Light + Crowded + Activity)
            final_risk = "Low Risk"

        print(f"   Final Result: {final_risk}")

        analysis = {
            'visual_risk': final_risk, 
            'features_detected': features
        }
        return jsonify(analysis)

    except Exception as e:
        print(f"🚨 ERROR during Visual AI analysis: {e}")
        return jsonify({'error': 'Visual AI model failed', 'details': str(e)}), 500


# --- 5. Start the Server ---
if __name__ == '__main__':
    print("Starting AI server (with REAL 3-Factor CV) on http://127.0.0.1:6001")
    app.run(port=6001, debug=False, threaded=True)