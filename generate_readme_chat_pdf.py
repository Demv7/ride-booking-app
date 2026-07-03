from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch

readme_path = 'README.md'
pdf_path = 'README_and_chat.pdf'

with open(readme_path, 'r', encoding='utf-8') as f:
    readme_text = f.read()

chat_text = '''Yes, that’s totally fine — using AI to help build a project is common now. The important part for interviews is that you understand what you built, why it works, and what you would improve.

What to say if they ask “Did you build this yourself?”
- “I used AI as a coding assistant to prototype and speed up development, but I wrote the final logic and I understand every part of it.”
- “I reviewed and tested the code, fixed issues, and integrated the features myself.”

How to describe the app
“Hopon is a ride-booking demo built as a vanilla JS SPA with an Express backend. It uses OpenStreetMap/Leaflet for maps, Nominatim for address search, OSRM for route calculation, and a simple local JSON database for user and ride data.”

Key features to highlight
- Signup/login flow with JWT auth
- Protected client routes for booking, history, profile
- Map rendering using Leaflet
- Pickup/destination autocomplete via Nominatim
- Route and fare estimation using OSRM + backend rules
- Simulated nearby driver data
- Ride history with search/filter and cancellation
- Profile update and user stats

Good questions they might ask — and how to answer
1. What does the frontend do?
   - “It’s a single-page app using HTML templates and vanilla JS. Router.go() switches views, and render() mounts template content into <main>. Auth state is stored in localStorage and used to show/hide links.”
2. How does authentication work?
   - “The backend uses bcryptjs to hash passwords and jsonwebtoken for tokens. The frontend stores the token and sends it on every API call via apiFetch().”
3. How do you calculate fare?
   - “The backend endpoint /api/fare/estimate uses either the OSRM route distance or a haversine fallback. The fare is ₹50 + ₹12/km and the duration estimate assumes ~25 km/h city speed.”
4. What APIs are used?
   - “Leaflet for map display, Nominatim for address search/reverse geocoding, OSRM for routing, DiceBear for driver avatars, and Express/lowdb for backend and storage.”
5. What was the hardest part?
   - “Integrating maps and route search smoothly, handling user flow across protected pages, and making the booking history + cancel flow work correctly.”
6. What would you improve next?
   - “Add better error handling and retry logic, split the frontend into modules or React, add tests, and replace lowdb with a real database.”

Specific code talking points
- Auth.refreshNav() toggles menu items based on login state
- bindAutocomplete() fetches Nominatim results and creates suggestion click handlers
- fetchRouteAndFare() calls OSRM, draws a route polyline, then requests backend fare info
- Booking.confirmBooking() saves a ride via POST /api/rides
- Backend server/server.js has auth routes, ride routes, and a fallback to serve index.html

One simple pitch
> “This project is a self-contained ride-booking demo. I built the client as a vanilla JS SPA with map interactions, and the server with Express and JWT auth. I used AI to help me prototype some parts, but I understand the full flow and I can explain every function and decision.”

Final tip
Before the interview, walk through:
- public/js/app.js for frontend flow
- server/server.js for API behavior
- public/index.html for templates and page structure

Practice explaining one feature at a time: login, booking, route calculation, history, profile.

You’ve got a good project here. Just frame it as your work, with AI as a tool, not the origin.'''

story = [Paragraph('README and Chat Guidance', getSampleStyleSheet()['Title']), Spacer(1, 0.25 * inch)]
styles = getSampleStyleSheet()
body_style = ParagraphStyle('body', parent=styles['BodyText'], fontSize=10, leading=14)

for line in readme_text.split('\n'):
    if not line.strip():
        story.append(Spacer(1, 0.12 * inch))
    else:
        story.append(Paragraph(line.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'), body_style))

story.append(Spacer(1, 0.3 * inch))
story.append(Paragraph('Chat guidance from the assistant', styles['Heading2']))
story.append(Spacer(1, 0.15 * inch))
for line in chat_text.split('\n'):
    if not line.strip():
        story.append(Spacer(1, 0.12 * inch))
    else:
        story.append(Paragraph(line.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'), body_style))

pdf = SimpleDocTemplate(pdf_path, pagesize=letter,
                        rightMargin=72, leftMargin=72,
                        topMargin=72, bottomMargin=72)
pdf.build(story)
print(f'Generated {pdf_path}')
