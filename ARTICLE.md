# DawaiSaathi: a Hindi medicine-strip helper for parents who live far from their children

*By the maintainer. Built for the AWS Amplify Your Ideas hackathon, Social Good category.*

## The problem I know from home

My family is from Bihar, and I work as a developer away from home. Like many families, we have a routine that depends on a phone call. A parent has three or four strips of medicine. The pharmacist said something about morning and night. The strip has English print so small that even I need to hold it under a light. The expiry date is written as "09/2026", and nobody is sure whether that means the start or the end of September.

When I am far away, I cannot see any of this. I cannot tell whether a strip is old, whether the evening tablet was taken, or whether a dose was skipped for three days. I only find out when something goes wrong, or when I ask on a call and get a cheerful "haan, sab theek hai".

I wanted a small tool for exactly this situation. It had to work for a person who reads Hindi more comfortably than English and may not like touching a phone. It had to help the family member who is far away.

## What DawaiSaathi does

DawaiSaathi (दवाई साथी, "medicine companion") is a web app that opens in the phone browser. There is no login and no install.

1. **Add a medicine.** You pick one of three sample strips or upload a photo of your own strip. The app shows what it read: name, strength, expiry month and year, and which times of day to take it.
2. **Check before saving.** Every field is editable. If the app cannot read a field, the field stays blank and says "पता नहीं / Unknown". It never fills in a guess. A wrong medicine name is worse than a blank one, so the person always confirms.
3. **See today's doses.** Doses are grouped into सुबह (morning), दोपहर (afternoon) and रात (night). Each has two large buttons, लिया (taken) and छूटा (missed). The 7-day adherence percentage updates as soon as you tap.
4. **See expiry clearly.** An expired strip gets a red badge that says "एक्सपायर हो चुकी". One expiring within 30 days gets an amber badge that says "जल्द एक्सपायर". A good one gets a green badge. The badges always carry words as well as colour. I count expiry to the end of the expiry month, because that is how printed expiry dates are normally read.
5. **Listen.** The सुनिए button reads the medicine name, timing and expiry aloud in Hindi using the browser's built-in speech. If the phone has no voice, the app says so.
6. **Tell the family.** One button copies a plain-text summary, or opens WhatsApp with it prefilled. The text is in Hindi and English. It lists the medicines, any expiry warnings, the adherence percentage and a reminder to ask a doctor or pharmacist. WhatsApp is the channel my family already uses, so I did not build a new one.

## Design choices for the audience

The base text is 20px. Buttons are at least 56px tall. The layout is a single column that fits a small phone. The colours are cream, deep teal and marigold, not a default blue dashboard. Hindi comes first and English sits beside it. Focus rings are visible, and nothing depends on animation.

The most important choice is what the app refuses to do. It does not diagnose, recommend doses, suggest substitutes or warn about interactions. It transcribes what is printed on the label, and every screen carries the line "यह सिर्फ़ लेबल की जानकारी है। दवा के बारे में डॉक्टर/फार्मासिस्ट से पूछें।" A tool for older people who may trust a screen too much has to be careful about its limits.

## How it is built

The app is a static single-page app in React and TypeScript, built with Vite. The logic that matters, such as expiry status, today's schedule, adherence and the share text, lives in one plain TypeScript module with unit tests. The tests cover end-of-month expiry, the 30-day warning, adherence with no records (it shows "no records", not 0%), and that the share text always includes the expired warning and the disclaimer. Another test checks that when no photo-reading service is configured, every field comes back unknown with confidence 0.

Data is saved in the browser's localStorage under one key, so there is no server to run and no personal health data leaves the phone unless the user chooses to share it. A small service worker caches the app shell so it opens again without a connection.

Photo reading is optional. If an OCR endpoint is configured at build time, the app posts the photo to it and uses only the fields that come back valid. In this version I have not connected any such endpoint, so photo upload leads to the manual form. I would rather say that plainly than show a demo that pretends to read photos.

## Using AWS Amplify

I used the AWS Amplify hosting flow for the static build and an `amplify.yml` that runs the tests and the production build. [CONFIRM AFTER DEPLOY: hosting method used, Amplify app region, and whether the Agent Toolkit `aws-amplify` skill was installed and what it helped with.] The live app is at [CONFIRM AFTER DEPLOY: live URL], the code is at [CONFIRM AFTER DEPLOY: GitHub repo URL], and the demo video is at [CONFIRM AFTER DEPLOY: video URL].

## What I would do next

- Connect a real photo-reading service, and keep the same rule: unread fields stay blank and the person confirms.
- Add reminders that work when the phone is locked.
- Let a family member see the adherence summary without the parent having to press share.
- Test with real older users in Hindi and in Bhojpuri-speaking homes, and change whatever confuses them.

## Why Social Good

This is a small tool, and I do not claim it fixes anything large. But expired and mixed-up medicines in a home with older people are common and avoidable. If a strip is flagged red before it is used, or a son in Mumbai sees that the week's doses were missed, a problem gets caught earlier. That is the whole idea. [CONFIRM AFTER DEPLOY: any real feedback from testing with family members, if collected.]
