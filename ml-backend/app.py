from flask import Flask, request, jsonify, send_file
# In app.py
from utils.text_recognizer import TextRecognizer
from flask_cors import CORS
from PIL import Image
import numpy as np
import tensorflow as tf
import joblib
import os
import uuid
import cv2

# ========================
# Dummy class for unpickling the manuscript pipeline
# ========================
class ManuscriptRestorationPipeline:
    def __init__(self, *args, **kwargs):
        pass
    def restore(self, image):
        # Replace with your real logic if needed
        return image

# ========================
# Flask app setup
# ========================
app = Flask(__name__)
CORS(app)
UPLOAD_FOLDER = "uploads"
OUTPUT_FOLDER = "static"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)

# ========================
# Load models
# ========================
print("🔹 Loading models...")
photo_model = tf.keras.models.load_model("models/simple_restoration_model (2).h5", compile=False)
best_model = tf.keras.models.load_model("models/best_restoration_model.h5", compile=False)
manuscript_model = joblib.load("models/manuscript_pipeline.pkl")
print("✅ Models loaded successfully!")

# ========================
# Helper functions
# ========================
def preprocess_image_tf(image, target_size=(256, 256), mode="photo"):
    """Prepare image for TensorFlow models."""
    if mode == "writing":
        gray = image.convert("L")
        img_array = np.array(gray)
        resized = cv2.resize(img_array, target_size)
        input_data = np.expand_dims(resized, axis=(0, -1)) / 255.0  # shape: (1, 256, 256, 1)
    else:
        rgb = image.convert("RGB")
        img_array = np.array(rgb)
        resized = cv2.resize(img_array, target_size)
        input_data = np.expand_dims(resized, axis=0) / 255.0  # shape: (1, 256, 256, 3)
    return input_data

def postprocess_image_tf(pred, mode="photo"):
    """Convert model prediction back to PIL image."""
    pred = np.clip(pred[0] * 255, 0, 255).astype(np.uint8)
    if mode == "writing":
        pred = pred.squeeze()  # shape -> (256, 256)
        return Image.fromarray(pred, mode="L")
    else:
        return Image.fromarray(pred)

# ========================
# Routes
# ========================
@app.route('/')
def home():
    return "✅ AI Restoration Backend Running!"

@app.route('/restore', methods=['POST'])
def restore_image():
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image uploaded'}), 400
        if 'mode' not in request.form:
            return jsonify({'error': 'No mode selected'}), 400

        file = request.files['image']
        mode = request.form['mode']  # "photo", "writing", "manuscript"

        # Save uploaded file
        filename = f"{uuid.uuid4().hex}_{file.filename}"
        input_path = os.path.join(UPLOAD_FOLDER, filename)
        file.save(input_path)

        # Check file exists
        if not os.path.exists(input_path):
            return jsonify({'error': f'File not saved: {input_path}'}), 500

        # Open image
        image = Image.open(input_path).convert("RGB")
        img_array = np.array(image)

        # Process according to mode
        if mode == "photo":
            input_data = preprocess_image_tf(image, mode="photo")
            pred = photo_model.predict(input_data)
            output_img = postprocess_image_tf(pred, mode="photo")

        elif mode == "writing":
            input_data = preprocess_image_tf(image, mode="writing")
            pred = best_model.predict(input_data)
            output_img = postprocess_image_tf(pred, mode="writing")

        elif mode == "manuscript":
            if hasattr(manuscript_model, "restore"):
                output_array = manuscript_model.restore(img_array)
                output_img = Image.fromarray(output_array)
            else:
                output_img = image
        else:
            return jsonify({'error': 'Invalid mode'}), 400

        # Save output
        output_filename = f"{uuid.uuid4().hex}_restored.jpg"
        output_path = os.path.join(OUTPUT_FOLDER, output_filename)
        output_img.save(output_path)

        print(f"✅ Image restored successfully: {output_path}")
        return send_file(output_path, mimetype='image/jpeg')

    except Exception as e:
        import traceback
        print("❌ Exception in /restore route:", traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ========================
# Run app
# ========================
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
