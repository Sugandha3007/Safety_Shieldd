import pandas as pd
import joblib # This is used to save our model
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import OneHotEncoder
from sklearn.ensemble import RandomForestClassifier
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.metrics import accuracy_score

print("--- 🧠 AI Model Trainer (train.py) ---")

# --- 1. Load Data ---
# We define the path to the training data
# It goes up one level (..) and then into the /data folder
data_path = '../data/training_data.csv'

try:
    data = pd.read_csv(data_path)
    print(f"✅ Successfully loaded {len(data)} rows from training_data.csv")
except FileNotFoundError:
    print(f"🚨 ERROR: Cannot find file at {data_path}")
    print("Please make sure 'training_data.csv' is in the 'data' folder.")
    exit()
except Exception as e:
    print(f"🚨 ERROR loading data: {e}")
    exit()

# Clean up any bad data rows (like the "WELCOME" or "A" I saw in your file)
# We will only keep rows where 'time_hour' is a valid number
data = data.dropna() # Drop rows with any missing values
data = data[pd.to_numeric(data['time_hour'], errors='coerce').notnull()]
data['time_hour'] = pd.to_numeric(data['time_hour'])
print(f"   Cleaned data, {len(data)} valid rows remaining.")

# --- 2. Define Features (X) and Target (y) ---
features = ['latitude', 'longitude', 'time_hour', 'day_of_week']
target = 'incident_type'

X = data[features]
y = data[target]

# --- 3. Preprocessing (Convert text to numbers) ---
categorical_features = ['day_of_week']
numeric_features = ['latitude', 'longitude', 'time_hour']

preprocessor = ColumnTransformer(
    transformers=[
        ('num', 'passthrough', numeric_features),
        ('cat', OneHotEncoder(handle_unknown='ignore'), categorical_features)
    ])

# --- 4. Define the Model ---
model = RandomForestClassifier(n_estimators=100, random_state=42)

# --- 5. Create a "Pipeline" ---
pipeline = Pipeline(steps=[('preprocessor', preprocessor),
                           ('model', model)])

# --- 6. Split Data for Training and Testing ---
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

print(f"Training with {len(X_train)} data points...")

# --- 7. Train the Model! ---
pipeline.fit(X_train, y_train)

print("✅ Model has been trained.")

# --- 8. Test the Model ---
y_pred = pipeline.predict(X_test)
accuracy = accuracy_score(y_test, y_pred)
print(f"📊 Model Accuracy on Test Data: {accuracy * 100:.2f}%")

# --- 9. Save the Final Model ---
model_filename = 'safety_model.joblib'
joblib.dump(pipeline, model_filename)

print(f"✅ Final model saved to '{model_filename}'")
print("------------------------------------------")