# --- D:\hackathon_folder\ai_model\model_trainer.py (START) ---
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
import joblib

# 1. Prepare Data
# NEW: Added weather_condition
data = {
    'latitude': [30.34, 30.34, 30.36, 30.36, 30.34, 30.35, 30.34, 30.35, 30.36, 30.36],
    'longitude': [76.38, 76.38, 76.40, 76.39, 76.38, 76.39, 76.38, 76.39, 76.40, 76.39],
    'time_hour': [10, 23, 1, 19, 14, 20, 22, 11, 15, 3],
    'day_of_week': ['Tuesday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'],
    'weather_condition': ['clear sky', 'rain', 'fog', 'mist', 'clear sky', 'scattered clouds', 'clear sky', 'clear sky', 'rain', 'snow'],
    'risk_level': ['Low Risk', 'High Risk', 'High Risk', 'Medium Risk', 'Low Risk', 'Medium Risk', 'High Risk', 'Low Risk', 'Medium Risk', 'High Risk']
}
df = pd.DataFrame(data)

# 2. Convert Categorical Data
df_encoded = pd.get_dummies(df, columns=['day_of_week', 'weather_condition'], drop_first=True)
X = df_encoded.drop('risk_level', axis=1)
y = df_encoded['risk_level']

# Ensure all possible weather columns exist for consistency when predicting
# You can add more weather conditions here if you plan to test them
for condition in ['rain', 'fog', 'mist', 'snow', 'scattered clouds']:
    if f'weather_condition_{condition}' not in X.columns:
        X[f'weather_condition_{condition}'] = 0
        
# 3. Train Model
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=42)
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X_train, y_train)

# 4. Save Model and Feature List (CRITICAL STEP)
# The feature list is needed so the server knows which columns to expect
model_features = X.columns.tolist()
joblib.dump((model, model_features), 'safety_model.joblib')

print(f"Model trained and saved to safety_model.joblib with {len(model_features)} features.")

# --- D:\hackathon_folder\ai_model\model_trainer.py (END) ---