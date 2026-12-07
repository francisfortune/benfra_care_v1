Benfra Care — Smarter Pharmacy. Healthier Lives.

Benfra Care is an offline-first, interactive Web app that helps pharmacies turn a medication record into a clear, patient-friendly take-home envelope.

*Status:* Development stage for First Version



The Problem

Many patients leave the pharmacy with verbal instructions they forget, or a handwritten envelope they cannot read. This leads to missed doses and confusion, especially for patients with low literacy or who do not speak English fluently.

Benfra Care solves this by giving the pharmacist a structured workflow and giving the patient a simple, visual envelope they can follow at home.
What It Does

1. Pharmacist Workspace — Home
- Shows demo records created
- Shows mode: Local / Offline / No API connections
- One clear action: *+ New dispensing record*
- Explains the 4-step flow upfront

2. New Dispensing Record — 4 Steps

*Step 1 of 4: Patient Details*
- Patient name / display name
- Record reference (optional, e.g. DEMO-001)
- Data stays in the current browser session. Nothing is sent to a server.

*Step 2 of 4: Add a Medication*
Fields adapt to your selection:

- *Dosage Form:* Tablet / Capsule / Liquid
    - Tablet / Capsule: Shows envelope quantity
    - Liquid: Hides envelope quantity, dose unit changes to mL
- *Medication Identity:* Medication name, brand name (optional), strength
- *Dose:* Dose per administration, dose unit
- *Instruction Mode:*
    - *Fixed Course:* Interval (hours), intended start time, duration (days)
    - *When Necessary:* No fixed times, no duration, no quantity calculation. Shows "When necessary" on the envelope.
- *Food Instruction:* Pharmacist-reviewed wording panel. The pharmacist must select or write and approve the final wording.

*Step 3 of 4: Medication List / Record Review*
- Review all medications for one patient
- Edit / Remove / Add another medication
- See interval, duration, and food wording before moving to coding

*Step 4 of 4: Medication Coding / Presentation Setup*
- Assign each medication a code for its envelope
- *Coding Modes:*
    - Colour + Alphabet
    - Colour only
    - Alphabet only
- Example: A = Blue, B = Green, C = Purple
- Codes stay stable while you edit the record

3. Envelope Editor
- Live preview of what the patient will take home
- Toggle what shows on the envelope: dosage form, food instruction, colour, quantity, etc.
- Hiding an element here does *NOT* delete the source record
- Medication name, strength, approved instruction summary, and "Produced by" are mandatory and cannot be hidden

4. Print Preview / PDF
- One envelope per medication
- For Fixed Course: Day / Morning / Afternoon / Night table
- For When Necessary: Clear "When necessary" label, no fake schedule
- Print or Save as PDF from the browser

---

Key Features

- *100% Offline* — Works with no internet connection
- *No Backend, No API* — Data stays on the device
- *Adaptive Forms* — Fields change by dosage form and instruction mode
- *Colour + Alphabet Coding* — For low-literacy patients
- *Live Envelope Preview* — What you see is what the patient takes home
- *Print / Save as PDF* — Ready for real pharmacy use
- *Pharmacist-in-the-Loop* — No instruction is final until the pharmacist reviews and approves it

---

App Flow — Example

1. Home → + New dispensing record
2. Enter patient display name
3. Add Medication 1 → Tablet → Fixed Course
4. Add Medication 2 → Liquid → When Necessary
5. Add Medication 3 → Capsule → Fixed Course
6. Review list → Continue
7. Assign codes: A, B, C
8. Open Envelope Editor → Adjust toggles → Preview
9. Print Preview → Print / Save as PDF

---

Tech Stack


- Runs in any modern mobile browser
- Designed to become a PWA with IndexedDB persistence

---

How To Run

1. Clone the repo:
   ```bash
   git clone https://github.com/YOUR-USERNAME/benfra-care.git
   cd benfra-care
