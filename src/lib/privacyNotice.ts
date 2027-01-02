// Shared by the React route and the static page. Keep unverified practices
// explicit until the operator and legal reviewer have confirmed them.
export const privacySummary="Draft for review. This notice explains how JAVLIN uses information when you browse, register, apply or take an assessment.";
export const privacyReview="The operator still needs to confirm its legal name and address, the grievance contact, legal grounds, age rules outside assessments, storage locations, international transfers and the remaining retention details. Contact hello@javlin.space before sharing information if you need clarification.";

export const privacySections=[
  {
    title:"Your account and profile",
    paragraphs:[
      "Supabase Authentication handles sign-in with an email address or mobile number and a password. Your profile includes your name, college, course, year of study and gender. A mobile number is required to complete your profile and is stored separately. You can add a photo, headline and Instagram handle.",
      "New profiles start public. You can choose private before finishing setup or change it later in Dashboard or Settings. Public profiles can appear in Circle, college searches and direct links. People may see your education, photo, headline, Instagram handle, badges and the skills, experience and records you make public.",
      "Private profiles are hidden from discovery. An existing connection can still see your name. During team formation, participants may see your name, college and photo. Active teammates can see basic profile details even when your profile is private. Your phone number and gender stay off public profiles. Anyone who already has your profile photo link can still open it."
    ]
  },
  {
    title:"Reviews, messages and notifications",
    paragraphs:[
      "If a college review is approved, its display name or nickname, rating and text are public. Public content can appear in search results and cached copies. Leave personal contact details out of reviews and proof links.",
      "JAVLIN stores connection requests, messages, membership changes and read status to run your inbox. Direct chats are for accepted connections. Team messages are visible to participants in that group. Leaving the chat does not cancel your competition entry. The group closes when the competition is marked finished. Other participants may keep copies of what they saw.",
      "Push notifications are optional and require browser permission. Firebase Cloud Messaging uses a device token to deliver alerts. A notification can appear on your lock screen. You can turn off alerts in Settings or your browser independently of analytics."
    ]
  },
  {
    title:"Events and QR tickets",
    paragraphs:[
      "When you get a ticket on JAVLIN, we store your attendee name, answers, any requested uploads, the ticket code and check-in status. You and authorised JAVLIN administrators can access the registration. Administrators can review responses and download files to manage entry. Keep the single-use QR code private.",
      "The separate List your event form for organisers is hosted by Tally. Information you enter there goes to the form owner through Tally. Other external registration and application sites have their own privacy practices."
    ]
  },
  {
    title:"Competitions, certificates and applications",
    paragraphs:[
      "Before a competition registration, you can review the contact details you agree to share with JAVLIN and the named organiser, including your name, email and phone number. JAVLIN stores the roster, team invitations, registration status, entries and results. Contact details stay off team cards.",
      "Certificates are generated on demand from registration data. Anyone with the verification link can see the name, college, team, competition, organiser and issue date on it, even if the profile is private. Sharing a link with a social network gives that service access to it.",
      "JAVLIN can store résumés you create or upload. A submitted application can include a copy of your résumé, contact details, answers and documents for review by authorised recipients. Check the recipient and the information requested before submitting."
    ]
  },
  {
    title:"Assessments and recordings",
    paragraphs:[
      "Monitored assessments require you to confirm you are at least 18 and agree to the rules and monitoring before starting. They need camera and microphone permission. Your device checks face presence, movement and sound levels. Facial landmarks are discarded. Page changes and interruptions can be recorded for review. Movement alone does not decide the result.",
      "The pre-test screen describes what will be captured. Local checks save no photos, audio or video. Where recording is enabled, webcam photos, audio samples or interview clips go to private Google Drive storage for authorised JAVLIN administrators. These files are set to expire after 15 days. The operator needs to verify that cleanup has run.",
      "Answers, marks, consent records and incident logs are stored separately. For a result appeal, use the assessment appeal option within 48 hours. Contact us about accessibility arrangements or deletion requests."
    ]
  },
  {
    title:"Storage and optional analytics",
    paragraphs:[
      "Cloudflare serves JAVLIN. Supabase handles accounts, application data and file storage. These services may process technical data such as IP addresses and request logs for delivery and security. Linked services such as YouTube can receive connection information when their content loads.",
      "Your browser keeps sign-in information, preferences and some work in progress. If you choose to save a profile draft, the same tab can restore your name, college, course and year for one hour. Event drafts can remember your name and college for one hour. They exclude other answers and uploads.",
      "Google Analytics is off until you allow it. Your choice applies to this browser, including on shared devices. If allowed, JAVLIN sends the public section viewed and a signal when an event ticket is confirmed. It uses a temporary measurement identifier. Google can receive technical information such as your IP address and browser type.",
      "JAVLIN does not send ticket codes, event or student IDs, names, search terms, form answers or uploads in these analytics events. You can decline here or in Settings at any time. Changing your choice stops future measurement. Previously received data may remain with Google."
    ]
  },
  {
    title:"Your choices, retention and contact",
    paragraphs:[
      "Use Dashboard to edit profile details and Settings to change visibility. To request a copy, correction, deletion or account closure, email hello@javlin.space. Describe the feature and the request. Never include a password, verification code or private ticket. We may need to verify your identity.",
      "JAVLIN has set a 15-day retention period for event answers, uploaded documents and direct messages. The start of each period and the deletion process still need confirmation. Files and messages may remain available beyond that period until cleanup is verified.",
      "Retention for other account information, logs and backups is still under review. Restricting a profile or deleting data from JAVLIN cannot recall copies already shared with others.",
      "If you are under 18, do not take a monitored assessment. Where parental or guardian consent is required, wait until it is in place before using the relevant feature."
    ]
  }
];
