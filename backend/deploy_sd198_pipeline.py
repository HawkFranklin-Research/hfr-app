import os
import sys
import csv
import json
import io
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image
import firebase_admin
from firebase_admin import firestore, storage

BASE_DATA_DIR = "/Users/vatsal1/Projects/github/DermoLens/sd198-top25-external-test"
MANIFEST_PATH = os.path.join(BASE_DATA_DIR, "metadata/case_manifest.csv")
LABEL_SCHEMA_PATH = os.path.join(BASE_DATA_DIR, "metadata/label_schema_25class.json")
OUTPUT_MANIFEST_PATH = "/Users/vatsal1/Projects/web-apps/hfr-app/react-app/scripts/data/sd198_ground_truth_manifest.json"

PROJECT_ID = "hfr-app-6c756"
STORAGE_BUCKET = "hfr-app-6c756.firebasestorage.app"
STUDY_ID = "sd198_25class"

print(f"=== Initializing SD-198 Pipeline for {PROJECT_ID} ===")
if not firebase_admin._apps:
    firebase_admin.initialize_app(options={
        'projectId': PROJECT_ID,
        'storageBucket': STORAGE_BUCKET
    })

db = firestore.client()
bucket = storage.bucket()

# 1. Load Labels
with open(LABEL_SCHEMA_PATH, "r") as f:
    label_data = json.load(f)

classes_25 = [item["label"] for item in sorted(label_data["labels"], key=lambda x: x["index"])]
print(f"Loaded {len(classes_25)} canonical classes:")
print(", ".join(classes_25[:5]) + " ... " + ", ".join(classes_25[-3:]))

# 2. Load Manifest
cases = []
with open(MANIFEST_PATH, "r") as f:
    reader = csv.DictReader(f)
    for idx, row in enumerate(reader):
        cases.append({
            "idx": idx,
            "pseudo_case_id": row["pseudo_case_id"],
            "image_id": row["image_id"],
            "image_path": row["image_path"],
            "label_25": row["label_25"],
            "label_index_25": int(row["label_index_25"]),
            "sha256": row.get("sha256", "")
        })

print(f"Loaded {len(cases)} cases from manifest.")

# 3. Convert & Upload Worker
def process_and_upload_case(case_info):
    local_img_path = os.path.join(BASE_DATA_DIR, case_info["image_path"])
    image_id = case_info["image_id"]
    blob_name = f"cases-sd198/{image_id}.webp"
    
    # Check if already exists in bucket
    blob = bucket.blob(blob_name)
    
    # Convert JPG to WebP in memory
    img = Image.open(local_img_path)
    # Convert RGBA or CMYK to RGB if needed
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGBA")
    elif img.mode != "RGB":
        img = img.convert("RGB")
        
    out_buffer = io.BytesIO()
    img.save(out_buffer, format="WEBP", quality=85, method=6)
    webp_bytes = out_buffer.getvalue()
    
    blob.cache_control = "public, max-age=31536000, immutable"
    blob.upload_from_string(webp_bytes, content_type="image/webp")
    
    # Download URL (standard Firebase Storage alt=media URL)
    url = f"https://firebasestorage.googleapis.com/v0/b/{STORAGE_BUCKET}/o/cases-sd198%2F{image_id}.webp?alt=media"
    
    return {
        "pseudo_case_id": case_info["pseudo_case_id"],
        "image_id": image_id,
        "url": url,
        "size_kb": len(webp_bytes) / 1024,
        "label_25": case_info["label_25"],
        "label_index_25": case_info["label_index_25"],
        "sha256": case_info["sha256"],
        "idx": case_info["idx"]
    }

print("\n--- Starting Parallel Image Conversion & Cloud Storage Upload (12 threads) ---")
start_time = time.time()
uploaded_records = {}

with ThreadPoolExecutor(max_workers=12) as executor:
    futures = {executor.submit(process_and_upload_case, c): c for c in cases}
    completed = 0
    for future in as_completed(futures):
        res = future.result()
        uploaded_records[res["pseudo_case_id"]] = res
        completed += 1
        if completed % 50 == 0 or completed == len(cases):
            print(f"Uploaded {completed}/{len(cases)} images ({time.time() - start_time:.1f}s)")

elapsed = time.time() - start_time
print(f"All {len(cases)} images converted to WebP and uploaded in {elapsed:.1f}s!")

# 4. Save Ground-Truth Manifest Locally
os.makedirs(os.path.dirname(OUTPUT_MANIFEST_PATH), exist_ok=True)
ground_truth_map = {
    c["pseudo_case_id"]: {
        "caseId": c["pseudo_case_id"],
        "imageId": c["image_id"],
        "trueLabel": c["label_25"],
        "trueLabelIndex": c["label_index_25"],
        "sha256": c["sha256"]
    }
    for c in cases
}

with open(OUTPUT_MANIFEST_PATH, "w") as f:
    json.dump({
        "studyId": STUDY_ID,
        "totalCases": len(cases),
        "classes": classes_25,
        "cases": ground_truth_map
    }, f, indent=2)

print(f"Ground-truth mapping safely preserved at {OUTPUT_MANIFEST_PATH}")

# 5. Seed Firestore Study & Questionnaire (Blinded)
print(f"\n--- Seeding Firestore Study: projects/{STUDY_ID} ---")
study_doc_ref = db.collection("projects").document(STUDY_ID)
study_payload = {
    "id": STUDY_ID,
    "name": "SD-198 Clinical Validation",
    "shortDescription": "External validation of 422 dermatological cases across 25 canonical disease classes.",
    "questionCount": len(cases),
    "status": "active",
    "tone": "tile-accent-gold",
    "options": classes_25,
    "requireTotal100": False,
    "consentText": "By continuing, you agree to participate in this study. Your responses will be saved with your clinician account for research analysis."
}
study_doc_ref.set(study_payload)

print(f"--- Seeding 422 Blinded Questionnaire Cases into projects/{STUDY_ID}/questionnaire ---")
# Firestore batches have a limit of 500 operations per batch
batch = db.batch()
batch_count = 0
total_committed = 0

# Sort cases by index to guarantee Case #1 to Case #422 order
sorted_cases = sorted(cases, key=lambda x: x["idx"])

for c in sorted_cases:
    pseudo_id = c["pseudo_case_id"]
    up_info = uploaded_records[pseudo_id]
    case_num = c["idx"] + 1
    
    q_doc_ref = study_doc_ref.collection("questionnaire").document(pseudo_id)
    q_payload = {
        "id": pseudo_id,
        "title": f"Case #{case_num}",
        "prompt": "Assign probability percentages across candidate diagnoses based on the provided clinical view.",
        "helper": "Allocate probabilities across the 25 classes (total should ideally sum to 100%).",
        "type": "probability_grid",
        "images": [up_info["url"]],
        "options": classes_25,
        "caseIndex": case_num,
        "totalCases": len(cases)
    }
    batch.set(q_doc_ref, q_payload)
    
    # Also write server-only ground truth
    gt_doc_ref = db.collection("studyGroundTruth").document(STUDY_ID).collection("items").document(pseudo_id)
    gt_payload = {
        "caseId": pseudo_id,
        "imageId": c["image_id"],
        "trueLabel": c["label_25"],
        "trueLabelIndex": c["label_index_25"],
        "sha256": c["sha256"]
    }
    batch.set(gt_doc_ref, gt_payload)
    
    batch_count += 2
    if batch_count >= 400:
        batch.commit()
        total_committed += (batch_count // 2)
        print(f"Committed {total_committed}/{len(cases)} questionnaire documents...")
        batch = db.batch()
        batch_count = 0

if batch_count > 0:
    batch.commit()
    total_committed += (batch_count // 2)
    print(f"Committed {total_committed}/{len(cases)} questionnaire documents.")

# 6. Retire Old derma_ai Study from Projects
print("\n--- Retiring Old derma_ai from projects list ---")
derma_ref = db.collection("projects").document("derma_ai")
derma_snap = derma_ref.get()
if derma_snap.exists:
    derma_ref.delete()
    print("Deleted projects/derma_ai (historical responses remain safely in 'responses' collection).")
else:
    print("projects/derma_ai already removed.")

print("\n=== PIPELINE COMPLETED SUCCESSFULLY! ===")
print(f"Study ID: {STUDY_ID}")
print(f"Cases seeded: {len(cases)}")
print("Storage path: cases-sd198/*.webp")
print(f"Cache-Control: public, max-age=31536000, immutable")
