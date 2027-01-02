// Shared by the React route and the static page. Keep promises distinct from
// operational checks that require evidence from the owner.
export const privacySummary="Nirpendra Singh operates JAVLIN for people aged 18 and over. Here’s what we collect, who can see it and how to make a privacy request.";
export const privacyContact="Nirpendra Singh is the operator and grievance officer. Email hello@javlin.space with a privacy concern or a request to access, correct or delete your data. We aim to respond within 48 hours.";
export const privacyReview="Draft for review. JAVLIN handles deletion requests manually. Legal review and confirmation of storage locations, international transfer safeguards and retention of logs and backups are pending.";

export const retentionNote="We review and remove expired event records and team messages manually. The periods below are our retention rules. Deletion can take longer if an end date is missing or a cleanup step fails. Contact us if a record remains beyond its deadline.";
export const retentionSchedule=[
  ["Event answers and uploaded event documents","15 days after the event ends."],
  ["Temporary team messages","The chat closes when the competition ends. We keep the messages for 15 more days."],
  ["Direct messages","No automatic expiry. Direct messages are kept indefinitely. Account or connection removal and verified deletion requests can affect what remains available."],
  ["Assessment photos, audio and video","15 days from the time the system reserves the upload, including any retries."],
  ["Saved résumés","Until you delete the résumé or close your account. A copy already submitted with an application is a separate record."],
  ["Competition results and certificate records","Only while needed to verify participation and results."]
];

export const privacySections=[
  {
    title:"Your account and profile",
    paragraphs:[
      "You must be at least 18 to create or use a JAVLIN account. If you believe a minor has an account, contact the grievance officer so we can investigate.",
      "Supabase Authentication handles sign-in by email or mobile number and password. To complete your profile we ask for your name, college, course, year of study, gender and a mobile number. We store the number separately. You can add a photo, headline and Instagram handle.",
      "New profiles start public. You can choose private during setup or later in Dashboard or Settings. A public profile can appear in Circle, college searches and direct links. People may see your education, photo, headline, Instagram handle, badges and the skills, experience and records you make public.",
      "Private profiles are hidden from discovery. An existing connection can still see your name. During team formation, participants may see your name, college and photo. Active teammates can see basic profile details. Your phone number and gender stay off public profiles. People with a direct link to your profile photo may still open it."
    ]
  },
  {
    title:"Reviews, messages and notifications",
    paragraphs:[
      "Approved college reviews show your display name or nickname, rating and text publicly. Public content can appear in search results and cached copies. Leave personal contact details out of reviews and proof links.",
      "JAVLIN stores connection requests, messages, membership changes and read status to operate your inbox. Direct chats are for accepted connections. Team messages are visible to group participants. Leaving a group keeps your competition entry intact. Participants may keep copies of what they saw.",
      "Optional push notifications use a Firebase Cloud Messaging device token and may appear on your lock screen. You can turn them off in Settings or your browser independently of analytics."
    ]
  },
  {
    title:"Events and QR tickets",
    paragraphs:[
      "To issue and check your ticket, JAVLIN stores your attendee name, answers, any requested uploads, ticket code and check-in status. You and authorised JAVLIN administrators can access the registration. Administrators can review answers and download uploads to manage entry. Keep the single-use QR code private.",
      "Tally hosts the separate List your event form for organisers. Information entered there goes to the form owner through Tally. External registration and application sites have their own privacy practices."
    ]
  },
  {
    title:"Organisers, applications and certificates",
    paragraphs:[
      "We never sell student personal information. We never share contact details for unrelated marketing without your consent. We share only the details needed for the specific event, competition or internship with its organiser, and only after you explicitly agree.",
      "For competitions, review your name, email and phone number before consenting. JAVLIN stores team invitations, rosters, entries, status and results. Contact details stay off team cards.",
      "For internships, your application may include contact and education details, a résumé or link, answers and documents. Check the recipient and the contents of your résumé before submitting. An external résumé host controls access to a linked file.",
      "We generate certificates on demand. Anyone with a verification link can see the name, college, team, competition, organiser and issue date, even for a private profile. Social networks you share with may also receive these details."
    ]
  },
  {
    title:"Assessments and recordings",
    paragraphs:[
      "Monitored assessments require separate agreement to the rules and monitoring, plus camera and microphone permission. Your device checks face presence, movement and sound levels. It discards facial landmarks. We may log page changes and interruptions for review. Movement alone does not decide the result.",
      "The pre-test screen explains what will be captured. Local checks save no photos, audio or video. When recording is enabled, webcam photos, audio samples or interview clips go to private Google Drive storage for authorised JAVLIN administrators. We never use assessment recordings to train AI models.",
      "We store answers, marks, consent records and incident logs separately. Appeal a result through the assessment appeal option within 48 hours. Contact us for accessibility arrangements or deletion requests."
    ]
  },
  {
    title:"Storage, international transfers and analytics",
    paragraphs:[
      "Cloudflare delivers JAVLIN. Supabase handles accounts, application data and files. Google Drive stores assessment media and Firebase delivers alerts. These providers may store or process information outside India. The laws of those countries may differ from Indian law. We do not promise India-only storage.",
      "Providers may process IP addresses and technical logs for delivery and security. Embedded services such as YouTube can receive connection information when their content loads.",
      "Your browser keeps sign-in information and preferences. If you enable drafts, this tab can remember profile details or your name and college for an event for one hour. Event drafts exclude other answers and files.",
      "Google Analytics is off until you allow it. Your choice applies to this browser, including on a shared device. If allowed, we report public section visits and confirmed event registrations with a temporary identifier. Google may receive your IP address and browser type.",
      "Analytics events exclude ticket codes, event and student IDs, names, search terms, answers and uploads. To withdraw consent at any time, choose Decline here or in Settings. This stops future measurement. Google may retain data received earlier."
    ]
  },
  {
    title:"Account deletion and your rights",
    paragraphs:[
      "Edit your profile in Dashboard or change visibility in Settings. To request deletion, choose Request account deletion in Settings and send the email draft. You can also write directly to the grievance officer, even if you cannot sign in. We may need to verify your identity. Never send passwords, verification codes or private tickets.",
      "We aim to complete account deletion within 30 days of your request. We may need to keep specific records for legal obligations or to verify results and certificates. We will explain any exceptions. Deletion cannot recall copies other people have already saved.",
      "You may also ask us for a copy of your data, request corrections, withdraw consent or raise a complaint. Tell us which feature is involved and what you want us to do."
    ]
  }
];
