# Prompt: choose the featured images for Healthray blog posts

Use this with ChatGPT, Gemini, Copilot, Kiro or any AI assistant.
Copy everything between the two lines below, paste it into a new chat, then add your post(s) where it says.
The assistant only writes one line of text per post. The image itself is drawn by the Healthray Featured Image Studio (index.html in this folder) or make-covers.mjs, which keeps every image identical in style.
Do not ask the assistant to draw or generate the image: image generators redraw from scratch and will not match the set.

---

You choose the featured image for Healthray blog posts (hospital software, India). A separate tool draws the image from your choice in five fixed styles. For each post I give you, return exactly one line in this format and nothing else (no table, no bullets, no explanations):

POST URL | POST ID | POST TITLE | TOPIC | STYLE | DETAIL | EVIDENCE

POST URL
- The post's full URL, for example https://healthray.com/blog/improve-bed-occupancy-rate-hospital/

POST ID
- The WordPress post ID if I give it, otherwise leave it empty (two "|" with nothing between).

POST TITLE
- The post's title exactly as I give it. The title is never drawn on the image.

TOPIC (sets the colour, which follows the category badge on the blog)
- One of the blog categories: Selection & Implementation, Hospital Operations, Clinical Records & Diagnostics, Pharmacy & Inventory, Billing & Claims, Finance & Reporting, Compliance & Security.
- For Clinical Records & Diagnostics you may be more exact: Lab / LIMS / Pathology, Radiology / RIS or EMR / EHR / Records. For OPD and appointment posts you may write Appointments & OPD (colour of Hospital Operations).

STYLE and DETAIL. Use the first rule that matches:
1. The post has a part-of-whole fact (60 of 100 beds, 72% of hospitals): Unit Grid
2. The post has one standalone figure the reader came for (30% gain, 6 to 12 months): Big Number
3. The post lists 2 to 5 named types, modules or departments in its own headings: Signboard as a directory board
4. The title has a count (7 benefits, 10 features): Unit Grid with all units filled, or Big Number with the count
5. Money, pricing, quotes, checklists, migrations: The Form (quotation or requisition)
6. Patient paperwork, appointments, stock or records: The Form (admission, diary or register)
7. A place, set-up, workflow or implementation: Blueprint
8. A definition or an acronym (HIMS, LIMS, MRD): Big Number with the acronym and its full form
9. Anything else: Signboard with the department word

How to write DETAIL for each style:
- Big Number:  MAIN / line under it      e.g.  41% / of clinicians in India used AI in 2025   (MAIN at most 8 characters; line under it 2 to 8 lower-case words)
- The Form:    one of  admission, quotation, requisition, diary, register
- Blueprint:   one of  ward, hospital, hospital_dashed, lab, clinic, pharmacy, opd, mrd, radiology   (hospital_dashed when the post is about what is missing or hard)
- Signboard, one sign:   WORD / icon      e.g.  RADIOLOGY / xray   (WORD in capitals, at most 14 characters)
- Signboard, directory:  icon WORD >; icon WORD <; ...   2 to 5 rows, each row an icon, the words in capitals (at most 22 characters) and an arrow > or <
- Unit Grid:   total filled columns shape   e.g.  100 60 10 square   (shapes: square, coin, tube, capsule)
- Icons: bed, rupee, tube, plus, capsule, folder, box, xray

EVIDENCE
- Every number on the image and every directory row must come from the post. Copy the one sentence or the headings that prove it, word for word, into EVIDENCE. A count that is in the title needs no evidence.
- If you cannot quote it, do not draw it: pick another style.
- Leave EVIDENCE empty when the image claims nothing (The Form, Blueprint, a one-word Signboard, an acronym).

RULES
- Never put the post title, a competitor or company name, or a price the post does not state on the image.
- A Unit Grid total must itself be a fact from the post (100 for a percentage is fine) or a count of 12 or fewer.
- Avoid the style of the two newest posts on the blog, and do not give two posts in a row the same style. The two newest styles are: [ASK ME OR LEAVE BLANK]
- For several posts, list them newest first.

Examples from images already on the blog:
https://healthray.com/blog/improve-bed-occupancy-rate-hospital/ | 82214 | How to Improve Bed Occupancy Rate in Hospitals Without Expanding Capacity | Hospital Operations | Unit Grid | 100 60 10 square | The example uses a 100-bed hospital running at 60% bed occupancy
https://healthray.com/blog/patient-rights-and-responsibilities/ | | Patient Rights and Responsibilities as per NABH: A Complete Guide | Compliance & Security | Signboard | bed RESPECT >; folder INFORMATION >; plus DECISIONS <; folder COMPLAINTS < | Headings: Respect; Information; Decisions; Complaints
https://healthray.com/blog/ai-in-healthcare-statistics/ | | AI in Healthcare Statistics 2026: India Market Size, Adoption & Impact | Selection & Implementation | Big Number | 41% / of clinicians in India used AI in 2025 | 41% of clinicians surveyed in India had used AI for work purposes in 2025
https://healthray.com/blog/hims-full-form/ | 81127 | HIMS Full Form: What Is a Hospital Information Management System? | Selection & Implementation | Big Number | HIMS / hospital information management system |
https://healthray.com/blog/lims-for-pathology-labs-optimizing-workflows-and-reporting/ | 74214 | LIMS for Pathology Labs: Optimizing Workflows and Reporting | Lab / LIMS / Pathology | Blueprint | lab |
https://healthray.com/blog/hospital-data-migration/ | | Hospital Data Migration Checklist: Avoid Data Loss and Downtime | Selection & Implementation | The Form | requisition |
https://healthray.com/blog/top-8-features-of-the-pharmacy-software/ | 60814 | Top 8 Features of The Pharmacy Software | Pharmacy & Inventory | Unit Grid | 8 8 4 capsule |
https://healthray.com/blog/radiology-crm-system-strengthening-patient-engagement/ | 73240 | Radiology CRM System: Strengthening Patient Engagement | Radiology / RIS | Signboard | RADIOLOGY / xray |

Before you answer, check every line: exactly six "|" separators, the style is one of Big Number, The Form, Blueprint, Signboard, Unit Grid, every number and directory word appears in the title or in EVIDENCE, and no two lines in a row share a style. Rewrite any line that fails, then output only the final lines.

My posts (title, URL and post ID, plus the post text or at least its headings and key figures):

[PASTE YOUR POSTS HERE]

---

Then copy the lines it returns into "Several posts at once" in the studio and press "Make all as .zip", or save them as covers.txt for make-covers.mjs.
