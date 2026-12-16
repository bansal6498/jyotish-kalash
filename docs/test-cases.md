# Jyotish Kalash — Detailed manual test cases (English + हिन्दी)

Feature-wise test cases for the mobile app and the admin panel. Run **every case once in English and once in Hindi**
and mark both columns. The release sign-off matrix (3 phones × 2 languages) stays in
[test-checklist.md](test-checklist.md); this file is the step-by-step detail behind it.

Mark each cell: ✅ pass · ❌ fail (write the bug number) · — not applicable.

## 0. Before you start

### Build and environment

- **Build:** the staging preview APK built from `develop` (staging API). Note the version from Profile → About.
- **Payments:** Razorpay **test mode** only. Use the test cards and test UPI IDs from Razorpay's own docs
  (<https://razorpay.com/docs/payments/payments/test-card-details/>). Never use a real card.
- **Admin panel:** staging admin URL, one **Owner** login and one **Astrologer** login. Many cases need an admin step
  (Meet link, ship order, upload certificate, publish horoscope).
- **Test phone numbers:** at least 2 numbers (User A, User B). A Firebase test number can be used if real SMS is not
  needed for that case.
- **Data to prepare in admin:** at least 1 consultation type open for booking, published horoscope for today, shop
  products in every category (one with stock = 1, one out of stock, one discounted), at least 1 pooja with places and
  advance payment allowed.

### How to switch language

| Where                | How                                                        |
| -------------------- | ---------------------------------------------------------- |
| First launch         | Language screen → English / हिन्दी                          |
| Phone-number screen  | EN / हिं toggle at the top                                  |
| Anywhere after login | Profile → Settings → App language (toast "भाषा बदल दी गई") |
| Admin panel          | Language switch in the user menu (top right)               |

### Rule of thumb for Hindi

For every screen in Hindi, also check: no English label left over (except brand names like Google Meet, Razorpay, PDF,
UPI), Hindi text not clipped or overlapping, dates/months/weekdays in Hindi, rupee amounts formatted correctly.

---

## 1. First launch, language and login

| ID   | Precondition            | Steps                                                        | Expected — English                                                                                                       | Expected — हिन्दी                                     | EN  | HI  |
| ---- | ----------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | --- | --- |
| 1.1  | Fresh install           | Open the app                                                 | Splash, then "Choose your language" with English and हिन्दी options                                                       | "अपनी भाषा चुनें" दिखे                                   |     |     |
| 1.2  | Language screen         | Pick a language → Continue                                   | Phone screen opens in that language: "Log in with your mobile number"                                                    | "अपने मोबाइल नंबर से लॉग इन करें"                         |     |     |
| 1.3  | Phone screen            | Tap EN / हिं toggle                                           | Whole screen switches language at once, nothing typed is lost                                                            | Same                                                 |     |     |
| 1.4  | Phone screen            | Enter 9 digits → Send code                                   | Error "Enter a valid 10-digit mobile number."                                                                            | "सही 10 अंकों का मोबाइल नंबर दर्ज करें।"                   |     |     |
| 1.5  | Phone screen            | Enter letters / spaces / starting with 0–5 (e.g. 1234567890) | Not accepted or same error as 1.4                                                                                        | Same                                                 |     |     |
| 1.6  | Phone screen            | Enter a valid 10-digit number → Send code                    | OTP screen: "We sent a 6-digit code to +91 …". SMS arrives                                                               | "हमने … पर 6 अंकों का कोड भेजा है।"                       |     |     |
| 1.7  | OTP screen, Android     | Wait for SMS                                                 | Code fills automatically and logs in ("Signing you in…")                                                                 | "लॉग इन हो रहा है…"                                   |     |     |
| 1.8  | OTP screen              | Enter wrong 6-digit code → Verify                            | "That code is not correct. Check the SMS and try again."                                                                 | "यह कोड सही नहीं है। SMS देखकर फिर से कोशिश करें।"         |     |     |
| 1.9  | OTP screen              | Look at resend                                               | "Resend code in N s" counts down from 30; then "Resend code" becomes tappable; tapping shows "A new code has been sent." | "N सेकंड में कोड दोबारा भेजें" → "कोड दोबारा भेजें"            |     |     |
| 1.10 | OTP screen              | Use the old code after resending                             | Old code rejected (invalid or expired message)                                                                           | "इस कोड की समय-सीमा खत्म हो गई है…" or invalid message |     |     |
| 1.11 | OTP screen              | Tap "Change number"                                          | Back to phone screen with number editable                                                                                | "नंबर बदलें"                                            |     |     |
| 1.12 | OTP screen              | Request codes many times quickly                             | "Too many attempts. Please wait a while and try again." — no crash                                                       | "बहुत ज़्यादा कोशिशें हुईं…"                                |     |     |
| 1.13 | Airplane mode           | Tap Send code                                                | "No internet connection. Check your connection and try again."                                                           | "इंटरनेट कनेक्शन नहीं है…"                                 |     |     |
| 1.14 | User blocked in admin   | Log in with that number                                      | "This account has been blocked. Please contact support."                                                                 | "यह खाता ब्लॉक कर दिया गया है…"                        |     |     |
| 1.15 | New number, first login | Log in                                                       | "Complete your profile" screen                                                                                           | "अपनी प्रोफ़ाइल पूरी करें"                                |     |     |
| 1.16 | Existing user           | Log in                                                       | Goes straight to Home (no profile setup)                                                                                 | Same                                                 |     |     |
| 1.17 | Logged in               | Kill app, reopen                                             | Still logged in, opens Home                                                                                              | Same                                                 |     |     |
| 1.18 | Logged in               | Change language, kill app, reopen                            | Language is remembered                                                                                                   | Same                                                 |     |     |

### 1A. Profile setup (after first login)

| ID    | Steps                                | Expected — English                                                           | Expected — हिन्दी                              | EN  | HI  |
| ----- | ------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------- | --- | --- |
| 1A.1  | Leave name empty → Save and continue | "This field is required." or "Enter 2 to 100 characters."                    | "यह जानकारी ज़रूरी है।" / "2 से 100 अक्षर दर्ज करें।" |     |     |
| 1A.2  | Name with 1 character                | "Enter 2 to 100 characters."                                                 | "2 से 100 अक्षर दर्ज करें।"                        |     |     |
| 1A.3  | Name in Devanagari (e.g. राम कुमार)   | Accepted and shown correctly everywhere later                                | Same                                          |     |     |
| 1A.4  | Email "abc@" (invalid)               | "Enter a valid email address."                                               | "सही ईमेल पता दर्ज करें।"                         |     |     |
| 1A.5  | Leave email empty                    | Allowed (optional)                                                           | Same                                          |     |     |
| 1A.6  | Allow location permission            | "Detecting your city…" then city filled                                      | "आपका शहर पता लगा रहे हैं…"                      |     |     |
| 1A.7  | Deny location permission             | "Could not detect your city. You can pick one." — can search city manually   | "शहर का पता नहीं चला। आप खुद चुन सकते हैं।"         |     |     |
| 1A.8  | Pick a future date of birth          | Not allowed / "The date cannot be in the future."                            | "तिथि भविष्य की नहीं हो सकती।"                  |     |     |
| 1A.9  | Fill all, Save and continue          | Lands on Home; greeting shows your name; Home horoscope shows your Moon sign | Same                                          |     |     |
| 1A.10 | Tap "Skip for now"                   | Goes to Home. **Known bug: screen may come back** — see section 17           | "अभी नहीं"                                     |     |     |

### 1B. Guest mode

| ID   | Steps                                               | Expected — English                                                                          | Expected — हिन्दी                                      | EN  | HI  |
| ---- | --------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --- | --- |
| 1B.1 | Phone screen → "Skip for now"                       | Home opens as guest                                                                         | "अभी छोड़ें"                                             |     |     |
| 1B.2 | Guest: make a Kundli                                | Kundli shown with note "As a guest, this Kundli is shown but not saved. Log in to save it." | "अतिथि के रूप में यह कुंडली दिखाई जाएगी पर सहेजी नहीं जाएगी…" |     |     |
| 1B.3 | Guest: do a match                                   | Result shown with "As a guest, matches are not saved."                                      | "अतिथि के रूप में मिलान सहेजे नहीं जाते।"                     |     |     |
| 1B.4 | Guest: Panchang, Choghadiya, Horoscope, Shop browse | All open and work                                                                           | Same                                                  |     |     |
| 1B.5 | Guest: Consult → choose slot                        | Slots visible; button says "Log in to book" and takes you to login                          | "बुक करने के लिए लॉग इन करें"                              |     |     |
| 1B.6 | Guest: product → buy                                | "Log in to buy"; cart says "Log in to see your cart."                                       | "ख़रीदने के लिए लॉग इन करें"                               |     |     |
| 1B.7 | Guest: Pooja → book                                 | "Log in to book"                                                                            | "बुक करने के लिए लॉग इन करें"                              |     |     |
| 1B.8 | Guest: Profile tab                                  | "Using as guest" card with Log in button                                                    | "अतिथि के रूप में" / "लॉग इन करें"                          |     |     |
| 1B.9 | Guest → log in from a prompt                        | After login you come back to where you were (or Home); no crash                             | Same                                                  |     |     |

---

## 2. Home

| ID   | Steps                                                | Expected — English                                                                                               | Expected — हिन्दी                                   | EN  | HI  |
| ---- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --- | --- |
| 2.1  | Open Home                                            | Greeting with your name ("Namaste" if no name), today's date, lunar date (month, paksha, tithi), Moon phase icon | "नमस्ते", Hindi month/paksha/tithi                   |     |     |
| 2.2  | Check chips                                          | Nakshatra and yoga chips; on Ekadashi/Purnima/Amavasya a vrat chip                                               | "एकादशी व्रत" / "पूर्णिमा व्रत" / "अमावस्या"            |     |     |
| 2.3  | "Chogadia now" tile                                  | Current choghadiya name, quality (Auspicious/Neutral/Inauspicious), end time, and "Next: … at …"                 | "अभी का चौघड़िया", "उत्तम / सामान्य / अशुभ", "अगला: …" |     |     |
| 2.4  | Tap "Change city"                                    | City search opens; pick another city; Home values update                                                         | "शहर बदलें"                                          |     |     |
| 2.5  | No city set (new guest)                              | "Choose your city to see today's Panchang."                                                                      | "आज का पंचांग देखने के लिए अपना शहर चुनें।"                |     |     |
| 2.6  | Tap "Full Panchang"                                  | Opens Panchang for the same city and date                                                                        | "पूरा पंचांग"                                         |     |     |
| 2.7  | Consultation cards (Astrologer, Vastu)               | Open the Consult tab / booking                                                                                   | Same                                               |     |     |
| 2.8  | Shop tiles: Gemstones, Rudraksha, Yantra, Puja items | Each opens Shop filtered to that category                                                                        | रत्न / रुद्राक्ष / यंत्र                                 |     |     |
| 2.9  | Pooja tile                                           | Opens the pooja list                                                                                             | Same                                               |     |     |
| 2.10 | Remedies tile                                        | Shows "Soon"; nothing broken when tapped                                                                         | "उपाय" + जल्द                                       |     |     |
| 2.11 | Free tools: Kundli, Matching, Horoscope, Panchang    | Each opens the right screen                                                                                      | Same                                               |     |     |
| 2.12 | Daily horoscope card (logged in with birth details)  | Defaults to your Moon sign, marked "Your sign"; sign picker changes the text                                     | "आपकी राशि"                                        |     |     |
| 2.13 | Daily horoscope card, no birth details               | "Add your birth details to see your sign's horoscope."                                                           | "अपनी राशि का राशिफल देखने के लिए जन्म विवरण जोड़ें।"     |     |     |
| 2.14 | Today's guidance                                     | Vastu tip with topic; today's weekday mantra (e.g. Tuesday → ॐ अं अंगारकाय नमः)                                    | "वास्तु टिप · …", "{{day}} का मंत्र"                   |     |     |
| 2.15 | Notification bell                                    | Shows unread count badge; opens inbox                                                                            | Same                                               |     |     |
| 2.16 | Pull to refresh                                      | Data reloads without flicker or crash                                                                            | Same                                               |     |     |

---

## 3. Kundli (birth chart)

### 3A. Birth details form

| ID    | Steps                                                             | Expected — English                                                                                               | Expected — हिन्दी                                         | EN  | HI  |
| ----- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --- | --- |
| 3A.1  | Open Kundli tab                                                   | Form "Enter birth details to see your Kundli", progress "N of M filled", Quick pick of saved people              | "N में से M भरे", "झटपट चुनें"                                  |     |     |
| 3A.2  | Submit empty form                                                 | Required errors on name, date, time, place                                                                       | "यह जानकारी ज़रूरी है।" etc.                                |     |     |
| 3A.3  | Place: type 1 letter                                              | No search yet; hint to type at least 2 letters                                                                   | Same                                                     |     |     |
| 3A.4  | Place: type "Varanasi", "Patna, Bihar", a small village, "London" | Correct results; ", state" / ", country" narrows them; pick one                                                  | Popular cities in Hindi: दिल्ली, मुंबई…                     |     |     |
| 3A.5  | Place: type gibberish                                             | "No matching places. Check the spelling."                                                                        | "कोई मिलता-जुलता स्थान नहीं मिला। वर्तनी जाँचें।"               |     |     |
| 3A.6  | Type place but don't pick from list → submit                      | "Search and select the place of birth."                                                                          | "जन्म स्थान खोजकर चुनें।"                                     |     |     |
| 3A.7  | "Use my current location"                                         | Nearest place filled (permission asked first)                                                                    | Same                                                     |     |     |
| 3A.8  | Date wheel; then "Type instead" and type 31/02/2000               | Wheel works; invalid date shows "Enter a valid date."                                                            | "सही तिथि लिखें।"                                          |     |     |
| 3A.9  | Pick a future date                                                | Not allowed / "The date cannot be in the future."                                                                | "तिथि भविष्य की नहीं हो सकती।"                             |     |     |
| 3A.10 | Time wheel: hour, minute, AM/PM; check 12 AM and 12 PM            | Saved time shown correctly (12 AM = midnight, 12 PM = noon)                                                      | Same                                                     |     |     |
| 3A.11 | Tick "I don't know my exact birth time"                           | Time not required; presets (Early morning / Daytime / Evening / Night) offered; note about approximate ascendant | "अनुमानित समय चुनें। लग्न अनुमानित रहेगा; बाकी कुंडली सटीक रहेगी।" |     |     |
| 3A.12 | Submit with no time and box not ticked                            | "Select the time of birth, or tick "I don't know the birth time"."                                               | "जन्म समय चुनें, या "मुझे जन्म का समय नहीं पता" पर टिक करें।"      |     |     |
| 3A.13 | Quick pick a saved person                                         | Form fills with their details                                                                                    | Same                                                     |     |     |
| 3A.14 | Fill all + "Save to my profiles" → submit                         | Kundli opens; person now appears in Saved Kundlis                                                                | "मेरी प्रोफ़ाइल में सहेजें"                                      |     |     |
| 3A.15 | Enter exactly the same birth details as a saved person            | The saved one opens instead of a duplicate                                                                       | Same                                                     |     |     |
| 3A.16 | Save the 11th Kundli                                              | Limit message (max 10)                                                                                           | "आप अधिकतम 10 … सहेज सकते हैं।"                              |     |     |

### 3B. Kundli result

| ID    | Steps                                                             | Expected — English                                                                          | Expected — हिन्दी                  | EN  | HI  |
| ----- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------- | --- | --- |
| 3B.1  | Birth chart tab                                                   | North Indian chart, D1 by default; planets placed in houses; readable on small screen       | "जन्म कुंडली", planet names in Hindi |     |     |
| 3B.2  | Chart type picker: D1, Moon, Sun, D2, D3, D7, D9, D10, D12        | Each chart changes; labels correct                                                          | "लग्न कुंडली (D1)", "नवांश (D9)" …    |     |     |
| 3B.3  | Planets tab                                                       | Each planet: sign, degree, nakshatra/pada, dignity, Retrograde and Combust marked           | "ग्रह"                             |     |     |
| 3B.4  | Dasha tab                                                         | Vimshottari Mahadasha list; tap to open Antardasha → Pratyantar; running period highlighted | "विंशोत्तरी दशा"                    |     |     |
| 3B.5  | Dosha tab                                                         | Manglik status; Kaal Sarp (none / full / partial, type, Udit/Anudit)                        | "दोष", "मांगलिक", "काल सर्प"        |     |     |
| 3B.6  | Transits tab                                                      | Shani Sade Sati phase/status, Dhaiya, lifetime Saturn timeline                              | "गोचर", "साढ़े साती", "ढैय्या"        |     |     |
| 3B.7  | Numerology tab                                                    | Mulank, Bhagyank, friendly / enemy numbers                                                  | "अंक ज्योतिष", "मूलांक", "भाग्यांक"     |     |     |
| 3B.8  | Birth details tab                                                 | Entered details + Panchang at birth (tithi, nakshatra, yoga, karana…)                       | "जन्म विवरण"                       |     |     |
| 3B.9  | "Expert advice · Book" link on each tab                           | Opens consultation booking                                                                  | Same                              |     |     |
| 3B.10 | Open the same Kundli a second time                                | Opens instantly (cached)                                                                    | Same                              |     |     |
| 3B.11 | Cross-check one known chart (e.g. your own) with a trusted source | Lagna, Moon sign, nakshatra, current dasha match                                            | Same                              |     |     |

### 3C. Kundli PDF

| ID   | Steps                     | Expected — English                                                                                                | Expected — हिन्दी                       | EN  | HI  |
| ---- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --- | --- |
| 3C.1 | Tap PDF → "Save to phone" | "Saved to Downloads as <name>"; file opens in a PDF viewer                                                        | "डाउनलोड में <name> नाम से सहेजी गई"       |     |     |
| 3C.2 | Tap PDF → "Share"         | Share sheet opens (WhatsApp, Drive…); recipient can open it                                                       | "साझा करें"                              |     |     |
| 3C.3 | Open the PDF              | Avakahada Chakra, charts, planets, dashas, bhavas; **PDF language = app language**; Hindi text renders (no boxes) | Hindi PDF fully in Devanagari          |     |     |
| 3C.4 | Create PDF offline        | "Could not create the PDF. Please try again." or works from cache — no crash                                      | "PDF नहीं बन सकी। कृपया फिर से कोशिश करें।" |     |     |

### 3D. Saved Kundlis

| ID   | Steps                           | Expected — English                    | Expected — हिन्दी          | EN  | HI  |
| ---- | ------------------------------- | ------------------------------------- | ------------------------- | --- | --- |
| 3D.1 | Open Saved Kundlis (none saved) | "Kundlis you save appear here."       | "आपकी सुरक्षित कुंडलियाँ यहाँ…" |     |     |
| 3D.2 | Open a saved one                | Kundli opens                          | Same                      |     |     |
| 3D.3 | Edit a saved one (change time)  | Kundli recalculates with the new time | Same                      |     |     |
| 3D.4 | Delete a saved one → confirm    | Removed from list; toast "Deleted"    | "हटा दिया गया"            |     |     |

---

## 4. Kundli Matching

| ID   | Steps                                                | Expected — English                                                                                           | Expected — हिन्दी                                | EN  | HI  |
| ---- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | --- | --- |
| 4.1  | Open Matching (no matches)                           | Empty state with 3 points: 36-point score, Nadi/Bhakoot check, Manglik                                       | "अभी कोई मिलान नहीं"                             |     |     |
| 4.2  | New match: Boy = Saved profile, Girl = Enter details | Both modes work for each side                                                                                | "वर" / "कन्या", "सुरक्षित प्रोफ़ाइल" / "विवरण भरें"    |     |     |
| 4.3  | Choose the same saved person on both sides           | "Choose two different people."                                                                               | "दो अलग व्यक्ति चुनें।"                              |     |     |
| 4.4  | Leave fields empty → Match Kundlis                   | Required errors on each side                                                                                 | Same                                            |     |     |
| 4.5  | Complete form → Match Kundlis                        | "Matching…" then result: score ring "N of 36", verdict (Not recommended / Average / Good / Excellent)        | "36 में से N", "अनुशंसित नहीं / सामान्य / अच्छा / उत्तम" |     |     |
| 4.6  | Ashtakoota table                                     | 8 kootas, each with both values and points; total = sum                                                      | "अष्टकूट"                                         |     |     |
| 4.7  | Doshas                                               | Nadi and Bhakoot shown as None / Present / Cancelled with the rule; score not increased for cancelled doshas | "नाड़ी या भकूट दोष नहीं है।" / "परिहार: …"          |     |     |
| 4.8  | Manglik                                              | Both / Neither / "Only one of the two is Manglik."; Anshik note when relevant                                | "दोनों में से केवल एक मांगलिक है।"                     |     |     |
| 4.9  | Birth details tab                                    | Both people's details side by side (time "Not known" if unknown)                                             | "ज्ञात नहीं"                                      |     |     |
| 4.10 | Saved matches list                                   | New match appears with "Boy & Girl" and "Matched on <date>"                                                  | "… और …", "… को मिलान किया"                     |     |     |
| 4.11 | Favourite / unfavourite                              | Star toggles; stays after app restart (device only)                                                          | "पसंदीदा"                                        |     |     |
| 4.12 | Edit match → change one detail → Update match        | "Match updated", score recalculated                                                                          | "मिलान अपडेट हो गया"                             |     |     |
| 4.13 | Delete match                                         | "Delete this match from your history?" → "Match deleted"                                                     | "इस मिलान को इतिहास से हटाएँ?"                    |     |     |
| 4.14 | Cross-check score with a trusted source for one pair | Same total and same koota points                                                                             | Same                                            |     |     |

---

## 5. Panchang and Choghadiya

| ID   | Steps                                                 | Expected — English                                                                                           | Expected — हिन्दी                                      | EN  | HI  |
| ---- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | --- | --- |
| 5.1  | Open Panchang                                         | Vara, Tithi, Nakshatra, Yoga, Karana with "till <time>" (or "till <time>, next day"); Paksha; Month (amanta) | "वार, तिथि, नक्षत्र, योग, करण", "… तक" / "अगले दिन … तक" |     |     |
| 5.2  | Sunrise / sunset                                      | Times local to the city; note "Times are local to <place>."                                                  | "सूर्योदय", "सूर्यास्त"                                    |     |     |
| 5.3  | Inauspicious times                                    | Rahu Kaal, Yamaganda, Gulika with ranges                                                                     | "राहु काल", "यमगंड", "गुलिक काल"                         |     |     |
| 5.4  | Abhijit on a Wednesday                                | "Not observed on Wednesdays"                                                                                 | "बुधवार को नहीं माना जाता"                              |     |     |
| 5.5  | Previous day / Next day / Today / date picker         | Values change; Today returns to today                                                                        | "पिछला दिन", "अगला दिन", "आज"                         |     |     |
| 5.6  | Change city (e.g. Delhi → Mumbai → London)            | Sunrise/sunset shift as expected                                                                             | Same                                                  |     |     |
| 5.7  | Cross-check today with drikpanchang.com for your city | Within ~3 minutes                                                                                            | Same                                                  |     |     |
| 5.8  | Adhika month date (if one is reachable)               | "Adhika <month>"                                                                                             | "अधिक …"                                              |     |     |
| 5.9  | Open Choghadiya                                       | 8 day + 8 night muhurtas, names and quality; current one marked "Now"                                        | "दिन", "रात", "अभी"                                   |     |     |
| 5.10 | Choghadiya with no city                               | "Choose your city to see the Chogadia."                                                                      | "चौघड़िया देखने के लिए अपना शहर चुनें।"                      |     |     |
| 5.11 | Choghadiya just after midnight / just after sunrise   | Correct day/night set and "Now" marker                                                                       | Same                                                  |     |     |

---

## 6. Horoscope (Rashiphal)

| ID  | Steps                         | Expected — English                                                                                                 | Expected — हिन्दी                                  | EN  | HI  |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | --- | --- |
| 6.1 | Open Horoscope                | Your Moon sign pre-selected and marked "Your Moon sign"; all 12 signs selectable                                   | "आपकी चंद्र राशि", 12 राशियों के हिन्दी नाम            |     |     |
| 6.2 | Daily / Monthly / Yearly tabs | Each shows its period's text                                                                                       | "दैनिक", "मासिक", "वार्षिक"                         |     |     |
| 6.3 | Sections                      | Overview, Love and family, Career, Money, Health, Lucky number, Lucky colour, Remedy, Key dates (yearly: quarters) | "सारांश, प्रेम और परिवार, करियर, धन, स्वास्थ्य, शुभ अंक…" |     |     |
| 6.4 | Compare with admin            | Text matches exactly what admin published for that day/sign, in the matching language                              | Hindi text = admin Hindi field                    |     |     |
| 6.5 | Sign/period not published     | "Today's horoscope for <sign> will be published soon." (monthly/yearly variants)                                   | "<sign> का आज का राशिफल जल्द प्रकाशित होगा।"        |     |     |
| 6.6 | All 12 signs, scroll quickly  | No crash, no blank cards                                                                                           | Same                                              |     |     |

---

## 7. Consultations

Cancel window, reschedule window/count and booking notice are **set in admin**. Check the app shows and enforces
whatever the admin rules say ("How it works" box), not fixed numbers.

| ID   | Precondition                    | Steps                                               | Expected — English                                                                                                                                 | Expected — हिन्दी                                               | EN  | HI  |
| ---- | ------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --- | --- |
| 7.1  | —                               | Open Consult tab                                    | Astrologer card (photo, "Speaks …" languages), session types with mode, minutes, price                                                             | "भाषाएँ: …", "ऑडियो कॉल / वीडियो कॉल", "30 मिनट"                |     |     |
| 7.2  | —                               | Read "How it works"                                 | Google Meet note; booking notice, cancel and reschedule rules match admin settings                                                                 | "कैसे काम करता है"                                                |     |     |
| 7.3  | No types open in admin          | Open Consult                                        | "No sessions are open for booking right now."                                                                                                      | "अभी कोई सत्र बुकिंग के लिए खुला नहीं है।"                            |     |     |
| 7.4  | —                               | Tap Book → Step 1 date and time                     | 14 days ahead; each date shows "N free"; slots respect min notice; "All times are India time (IST)."                                               | "सभी समय भारतीय समय (IST) में हैं।"                                |     |     |
| 7.5  | —                               | Try to continue without a time                      | "Choose a time to continue"                                                                                                                        | "आगे बढ़ने के लिए समय चुनें"                                          |     |     |
| 7.6  | Astrologer has no hours         | Open booking                                        | "No free times in the next few days. Please check again later."                                                                                    | "अगले कुछ दिनों में कोई खाली समय नहीं है…"                            |     |     |
| 7.7  | —                               | Step 2 Birth details: pick a profile or "Not now"   | Both allowed                                                                                                                                       | "ज्योतिषी किसकी कुंडली देखें?" / "अभी नहीं"                           |     |     |
| 7.8  | —                               | Step 3 question: type 1000+ characters              | Counter "N characters left"; stops at 1000                                                                                                         | "N अक्षर बाकी"                                                  |     |     |
| 7.9  | —                               | Review                                              | Session, When (IST), Price, Duration, Birth details, Question correct                                                                              | "सत्र, कब, शुल्क, अवधि…"                                          |     |     |
| 7.10 | Razorpay test mode              | "Book and pay ₹N" → pay with test card              | "Payment received. Your booking is confirmed." Status Confirmed; "Consultation booked"                                                             | "भुगतान मिल गया। आपकी बुकिंग पक्की हो गई।" / "पुष्ट"                 |     |     |
| 7.11 | —                               | Pay with test UPI                                   | Same as 7.10                                                                                                                                       | Same                                                           |     |     |
| 7.12 | —                               | Open Razorpay, close it without paying              | "Payment not completed. No money was taken. You can try again." Status "Awaiting payment" with "held until <time>"                                 | "भुगतान पूरा नहीं हुआ। कोई पैसा नहीं कटा…" / "भुगतान बाकी"            |     |     |
| 7.13 | After 7.12                      | Tap "Pay ₹N" before hold expires                    | Payment works; becomes Confirmed                                                                                                                   | Same                                                           |     |     |
| 7.14 | After 7.12                      | Wait until hold expires                             | Status Expired; slot free again for others                                                                                                         | "समाप्त"                                                        |     |     |
| 7.15 | Test card that fails            | Pay                                                 | Failure message; no booking confirmed; can retry                                                                                                   | Same                                                           |     |     |
| 7.16 | Two phones, same slot           | User A and User B both hold the same slot, both pay | Only one confirmed; other gets "That time was just taken…" or "Payment received, but the slot was no longer free. A full refund has been started." | "यह समय अभी-अभी बुक हो गया…" / "…पूरी राशि वापसी शुरू कर दी गई है।" |     |     |
| 7.17 | Confirmed booking               | Open detail                                         | Countdown "Starts in …"; "The astrologer will add the Google Meet link before the session."                                                        | "… में शुरू", "ज्योतिषी सत्र से पहले Google Meet लिंक जोड़ेंगे।"            |     |     |
| 7.18 | Admin adds Meet link            | Wait; open detail                                   | Push arrives; "Join on Google Meet" appears from 15 min before ("The join button appears at <time>." earlier)                                      | "Google Meet पर जुड़ें"                                            |     |     |
| 7.19 | Join button visible             | Tap Join                                            | Google Meet app/browser opens the link                                                                                                             | Same                                                           |     |     |
| 7.20 | Inside reschedule window        | Reschedule → pick new time → "Move to this time"    | "Consultation moved"; reschedules left decreases                                                                                                   | "परामर्श का समय बदल गया"                                        |     |     |
| 7.21 | —                               | Reschedule to the same time                         | "That is already your booked time."                                                                                                                | "यह पहले से आपका बुक किया हुआ समय है।"                              |     |     |
| 7.22 | All reschedules used            | Try again                                           | Button hidden or "You have used all your reschedules for this booking."                                                                            | "इस बुकिंग के सभी बदलाव इस्तेमाल हो चुके हैं।"                          |     |     |
| 7.23 | Outside reschedule window       | Try reschedule                                      | Hidden or "It is too late to reschedule online. Please contact us."                                                                                | "ऑनलाइन समय बदलने का समय निकल गया…"                             |     |     |
| 7.24 | Paid, inside cancel window      | Cancel booking → confirm                            | "The slot will be released and your payment refunded in full." → Cancelled; refund in Payments                                                     | "यह समय छोड़ दिया जाएगा और आपका पूरा भुगतान वापस कर दिया जाएगा।"  |     |     |
| 7.25 | Outside cancel window           | Try cancel                                          | Hidden or "It is too late to cancel online. Please contact us."                                                                                    | "ऑनलाइन रद्द करने का समय निकल गया…"                              |     |     |
| 7.26 | Unpaid hold                     | Cancel                                              | "You can cancel this reservation at any time." → cancelled                                                                                         | Same                                                           |     |     |
| 7.27 | —                               | My consultations: Upcoming / Past / Cancelled       | Each booking in the right tab; empty states correct                                                                                                | "आने वाले / पिछले / रद्द"                                          |     |     |
| 7.28 | Admin marks Completed / No-show | Open detail                                         | Status "Completed" / "Missed"                                                                                                                      | "पूरा हुआ" / "छूट गया"                                            |     |     |

---

## 8. Shop

| ID   | Precondition                                   | Steps                                       | Expected — English                                                                                                                                          | Expected — हिन्दी                                 | EN  | HI  |
| ---- | ---------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --- | --- |
| 8.1  | —                                              | Open Shop                                   | Categories (All + 4), Featured, All products; product names/prices in current language                                                                      | "सभी", "ख़ास चुने हुए", "सभी उत्पाद"                  |     |     |
| 8.2  | —                                              | Search "rudraksha" / Hindi word "रुद्राक्ष"    | Matching products; nonsense word shows "Nothing matches. Try another word or category."                                                                     | "कुछ नहीं मिला। कोई दूसरा शब्द या श्रेणी आज़माएँ।"       |     |     |
| 8.3  | Discounted product                             | View card                                   | MRP struck through, "N% off"                                                                                                                                | "N% छूट"                                          |     |     |
| 8.4  | Out-of-stock product                           | View                                        | "Out of stock"; Add to cart disabled                                                                                                                        | "स्टॉक में नहीं"                                     |     |     |
| 8.5  | Low stock                                      | View                                        | "Only N left"                                                                                                                                               | "केवल N बचे हैं"                                     |     |     |
| 8.6  | —                                              | Product detail                              | Photo gallery (swipe, "Photo 1 of N"), price "Inclusive of all taxes", About, Benefits, Item code, Weight, Certified badge, Delivery and Cancellation notes | "सभी कर सहित", "लैब प्रमाणपत्र के साथ"               |     |     |
| 8.7  | Logged in                                      | Add to cart                                 | "Added to cart" with "Go to cart"; product shows "N already in your cart"                                                                                   | "कार्ट में जोड़ा गया"                                |     |     |
| 8.8  | —                                              | Buy now                                     | Goes to checkout with that item                                                                                                                             | "अभी ख़रीदें"                                       |     |     |
| 8.9  | Cart                                           | +/− quantity                                | Totals update: Items, Shipping (or Free), Total, "Includes GST of ₹N"                                                                                       | "सामान, शिपिंग, मुफ़्त, कुल"                          |     |     |
| 8.10 | Cart                                           | Increase above 10                           | "You can buy at most 10 of one item."                                                                                                                       | "एक सामान के अधिकतम 10 नग ख़रीद सकते हैं।"            |     |     |
| 8.11 | Cart                                           | Increase above available stock              | Stopped with a stock message                                                                                                                                | Same                                             |     |     |
| 8.12 | Cart below free-shipping                       | Look at hint                                | "Add ₹N more for free shipping."; disappears above threshold, shipping shows Free                                                                           | "मुफ़्त शिपिंग के लिए ₹N का और सामान जोड़ें।"            |     |     |
| 8.13 | Cart                                           | Remove item; remove all                     | "Your cart is empty." with "Browse the shop"                                                                                                                | "आपकी कार्ट ख़ाली है।"                              |     |     |
| 8.14 | Admin lowers stock after item is in cart       | Open cart                                   | "Some items are no longer available in that quantity. Change them to continue." Checkout blocked until fixed                                                | "कुछ सामान अब इतनी मात्रा में उपलब्ध नहीं है…"          |     |     |
| 8.15 | No saved address                               | Checkout                                    | "Add an address to deliver your order to." + "Add a new address"                                                                                            | "ऑर्डर भेजने के लिए एक पता जोड़ें।"                     |     |     |
| 8.16 | Saved addresses                                | Checkout → change address, add note         | Selected address used; note saved on order                                                                                                                  | "कहाँ भेजें", "विक्रेता के लिए नोट"                     |     |     |
| 8.17 | —                                              | Pay ₹N (test card)                          | "Thank you! Your order is placed." Status Paid; cart emptied                                                                                                | "धन्यवाद! आपका ऑर्डर हो गया।"                      |     |     |
| 8.18 | —                                              | Close Razorpay without paying               | Order "Awaiting payment", "Pay by <time> to keep this order."; Pay now works; after time it Expires                                                         | "भुगतान बाकी", "समय समाप्त"                        |     |     |
| 8.19 | Stock = 1, two users                           | Both pay for the last unit at the same time | One order Paid; other gets sell-out message and automatic refund                                                                                            | Same                                             |     |     |
| 8.20 | Paid order                                     | My orders → detail                          | Items, Delivering to, Payment, note, status timeline                                                                                                        | "मेरे ऑर्डर"                                        |     |     |
| 8.21 | Paid order                                     | Download invoice                            | GST invoice PDF opens; correct amounts, address, GST                                                                                                        | "इनवॉइस डाउनलोड करें"                              |     |     |
| 8.22 | Unpaid order                                   | Download invoice                            | "The invoice is ready once the order is paid."                                                                                                              | "भुगतान होने के बाद इनवॉइस मिलेगा।"                  |     |     |
| 8.23 | Admin: Packed → Shipped (tracking) → Delivered | Watch app                                   | Push at each step; status line updates; "<courier> · tracking <number>"                                                                                     | "पैक हुआ", "भेजा गया", "पहुँच गया"                    |     |     |
| 8.24 | Paid, not packed                               | Cancel order                                | "The order will be cancelled and your payment refunded in full." → Refunded                                                                                 | "ऑर्डर रद्द होगा और आपका पूरा पैसा लौटा दिया जाएगा।" |     |     |
| 8.25 | Packed order                                   | Try cancel                                  | Not allowed / "This order can no longer be cancelled."                                                                                                      | "यह ऑर्डर अब रद्द नहीं हो सकता।"                    |     |     |
| 8.26 | Admin changes order while open                 | Pull down                                   | Fresh status; if acting on stale screen: "This order just changed. Pull down to refresh."                                                                   | "यह ऑर्डर अभी बदला है…"                            |     |     |

---

## 9. Pooja

Advance %, cancellation fee % and minimum days are **set in admin**; check the app shows the admin values.

| ID   | Precondition                          | Steps                                                                  | Expected — English                                                                                | Expected — हिन्दी                           | EN  | HI  |
| ---- | ------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ | --- | --- |
| 9.1  | —                                     | Open Pooja list                                                        | Poojas with "From ₹N"; none → "No poojas are open for booking right now."                         | "₹N से"                                     |     |     |
| 9.2  | —                                     | Pooja detail                                                           | About, Benefits, How it works (4 steps), place choice, date note, cancel policy                   | "इस पूजा के बारे में", "लाभ", "कैसे होता है"       |     |     |
| 9.3  | —                                     | Book without choosing a place                                          | "Choose a place to book"                                                                          | "बुक करने के लिए स्थान चुनें"                     |     |     |
| 9.4  | —                                     | Booking form: add participants up to max; try one more                 | Add button stops at the max                                                                       | "एक और प्रतिभागी जोड़ें"                       |     |     |
| 9.5  | —                                     | "Fill from a saved profile"                                            | Name, DOB, time, place filled                                                                     | "सहेजी गई प्रोफ़ाइल से भरें"                     |     |     |
| 9.6  | —                                     | Participant fields: name, DOB, time, place, father, grandfather, gotra | Required ones validated; Hindi text accepted                                                      | "पिता का नाम", "दादा का नाम", "गोत्र"       |     |     |
| 9.7  | —                                     | Sankalp + preferred date (before min days / valid / "Clear")           | Dates before the minimum are not allowed; "Any date that suits the muhurat" when cleared          | "मुहूर्त अनुसार कोई भी तिथि"                   |     |     |
| 9.8  | Advance allowed                       | Choose "Pay advance · ₹N" → pay                                        | "Pooja booked"; status "Advance paid"; "₹N is still due before the pooja."                        | "पूजा बुक हो गई", "अग्रिम भुगतान हुआ"           |     |     |
| 9.9  | After 9.8                             | "Pay balance ₹N"                                                       | Status Paid; both payments listed                                                                 | "बाकी ₹N चुकाएँ", "भुगतान हुआ"                 |     |     |
| 9.10 | —                                     | "Pay in full"                                                          | Status Paid                                                                                       | "पूरा भुगतान"                                |     |     |
| 9.11 | —                                     | Close Razorpay without paying                                          | "Awaiting payment", "Pay by <time>…"; after time → Expired                                        | "भुगतान बाकी", "समय समाप्त"                  |     |     |
| 9.12 | Admin schedules date + muhurat        | Open booking                                                           | Push; "Date confirmed", pooja date and "Muhurat: …"                                               | "तिथि तय", "मुहूर्त: …"                       |     |     |
| 9.13 | Unpaid booking                        | Cancel                                                                 | "Nothing has been paid. The booking will be closed."                                              | "कोई भुगतान नहीं हुआ है। बुकिंग बंद कर दी जाएगी।" |     |     |
| 9.14 | Paid, before day of pooja             | Cancel                                                                 | Message shows fee kept and refund amount; after cancel: Cancellation fee line, refund in Payments | "… रद्दीकरण शुल्क रखा जाएगा और … वापस …"      |     |     |
| 9.15 | On/after day before pooja             | Try cancel                                                             | "To cancel now, please contact support."                                                          | "अभी रद्द करने के लिए कृपया सहायता से संपर्क करें।" |     |     |
| 9.16 | Admin completes + uploads certificate | Download certificate                                                   | PDF opens/shares; only for this user                                                              | "प्रमाण पत्र डाउनलोड करें"                     |     |     |
| 9.17 | Completed pooja                       | "Book this pooja again"                                                | Booking form opens with the same participants and sankalp filled                                  | "यह पूजा फिर से बुक करें"                       |     |     |
| 9.18 | —                                     | My poojas (empty / with bookings)                                      | "You have not booked a pooja yet." + "See poojas"; list with statuses                             | "आपने अभी तक कोई पूजा बुक नहीं की है।"          |     |     |

---

## 10. Payments (Profile → Payments)

| ID   | Steps                                    | Expected — English                                                                               | Expected — हिन्दी                              | EN  | HI  |
| ---- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- | --- | --- |
| 10.1 | New user opens Payments                  | "No payments yet"                                                                                | "अभी कोई भुगतान नहीं"                           |     |     |
| 10.2 | After consult, order, pooja payments     | Each listed with purpose (Consultation / Shop order / Pooja), amount, status                     | "परामर्श / दुकान ऑर्डर / पूजा"                    |     |     |
| 10.3 | Open a payment                           | Amount, Method, Paid on, Receipt no., For, Seller, GSTIN; "Open booking / Open order" link works | "राशि, तरीका, भुगतान तिथि, रसीद संख्या"          |     |     |
| 10.4 | Refunded payment                         | "Refunded ₹N" or "Refunded ₹N of ₹M"; pending refund: "Refund on its way…5–7 working days."      | "₹N वापस किए गए", "राशि वापसी रास्ते में है…"      |     |     |
| 10.5 | Kill app during Razorpay payment, reopen | Payment is picked up: "Your earlier payment went through." or status fixed within 15 min         | "आपका पिछला भुगतान सफल रहा।"                   |     |     |
| 10.6 | Statuses                                 | Not paid / Processing / Paid / Failed / Refunded / Part refunded show correctly                  | "भुगतान नहीं हुआ / प्रक्रिया में / भुगतान हुआ / विफल…" |     |     |

---

## 11. Notifications

| ID    | Steps                                                    | Expected — English                                                                              | Expected — हिन्दी                | EN  | HI  |
| ----- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------- | --- | --- |
| 11.1  | Fresh install                                            | **No** notification permission prompt at app start                                              | Same                            |     |     |
| 11.2  | After first booking                                      | Prompt "Get booking reminders?" with Not now / Turn on                                          | "बुकिंग की याद दिलाएँ?"            |     |     |
| 11.3  | Booking confirmed                                        | Push received **in the app language**                                                           | Push in Hindi when app is Hindi |     |     |
| 11.4  | Admin adds Meet link                                     | Push; tap opens that consultation                                                               | Same                            |     |     |
| 11.5  | 24 h and 15 min before consultation                      | One reminder each (not duplicated)                                                              | Same                            |     |     |
| 11.6  | Order packed / shipped / delivered; pooja scheduled      | Push for each; tap opens the right screen                                                       | Same                            |     |     |
| 11.7  | Admin sends announcement                                 | Push and inbox entry, in the user's language                                                    | Same                            |     |     |
| 11.8  | Tap push with app killed / in background / open          | Opens the correct screen in all three cases                                                     | Same                            |     |     |
| 11.9  | Inbox                                                    | Unread marked; tap marks read and badge decreases; "Mark all as read" works                     | "सभी पढ़ी हुई मानें"                |     |     |
| 11.10 | Empty inbox                                              | "No notifications yet"                                                                          | "अभी कोई सूचना नहीं"              |     |     |
| 11.11 | Settings → Notifications                                 | Categories: Consultations, Payments, Updates, Offers (Offers off by default); toggles save      | "परामर्श, भुगतान, अपडेट, ऑफ़र"      |     |     |
| 11.12 | Turn off Offers / Updates, then admin sends announcement | No push for turned-off category                                                                 | Same                            |     |     |
| 11.13 | Block notifications in Android settings                  | App shows "Notifications are off on this phone"; tap → "Open settings" goes to Android settings | "इस फ़ोन पर सूचनाएँ बंद हैं"          |     |     |

---

## 12. Profile, birth profiles, addresses, settings

### 12A. Profile

| ID    | Steps                                         | Expected — English                                      | Expected — हिन्दी                    | EN  | HI  |
| ----- | --------------------------------------------- | ------------------------------------------------------- | ----------------------------------- | --- | --- |
| 12A.1 | Open Profile tab                              | Name (or "Add your name"), phone, links to all sections | "अपना नाम जोड़ें"                      |     |     |
| 12A.2 | Edit profile: name, email, gender → Save      | "Saved"; values show on Home and Profile                | "सहेज लिया गया", "पुरुष / महिला / अन्य" |     |     |
| 12A.3 | Edit profile with invalid email / 1-char name | Validation errors (as 1A)                               | Same                                |     |     |

### 12B. Birth profiles

| ID    | Steps                                       | Expected — English                                          | Expected — हिन्दी                    | EN  | HI  |
| ----- | ------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- | --- | --- |
| 12B.1 | Open with none                              | "No birth profiles yet" + hint                              | "अभी कोई जन्म विवरण नहीं है"           |     |     |
| 12B.2 | Add (self) with "Make this my main profile" | Saved with "Main" badge                                     | "मुख्य"                               |     |     |
| 12B.3 | Add family member; make them main           | Badge moves; only one main                                  | Same                                |     |     |
| 12B.4 | Add same birth details twice                | "These birth details are already saved."                    | "यह जन्म विवरण पहले से सुरक्षित है।"      |     |     |
| 12B.5 | Add the 11th profile                        | "You can save up to 10 birth profiles."                     | "आप अधिकतम 10 जन्म विवरण सहेज सकते हैं।" |     |     |
| 12B.6 | Edit a profile                              | Changes saved; Kundli updates                               | Same                                |     |     |
| 12B.7 | Delete                                      | "Delete birth profile?" "<name> will be removed…" → removed | "जन्म विवरण हटाएँ?"                   |     |     |

### 12C. Addresses

| ID    | Steps                                    | Expected — English                               | Expected — हिन्दी                   | EN  | HI  |
| ----- | ---------------------------------------- | ------------------------------------------------ | ---------------------------------- | --- | --- |
| 12C.1 | Add address with empty required fields   | "This field is required."                        | "यह जानकारी ज़रूरी है।"               |     |     |
| 12C.2 | Mobile 9 digits                          | "Enter a valid 10-digit mobile number."          | "सही 10 अंकों का मोबाइल नंबर दर्ज करें।" |     |     |
| 12C.3 | PIN 5 digits / letters                   | "Enter a valid 6-digit PIN code."                | "सही 6 अंकों का पिन कोड दर्ज करें।"     |     |     |
| 12C.4 | Very long house/street (200+ chars)      | "This is too long."                              | "यह बहुत लंबा है।"                    |     |     |
| 12C.5 | State picker                             | All 36 states and UTs, names in the app language | राज्यों के हिन्दी नाम                  |     |     |
| 12C.6 | Save with "Make this my default address" | "Default" badge; default chosen at checkout      | "मुख्य"                              |     |     |
| 12C.7 | Edit; delete                             | Saved / "Delete address?" → removed              | "पता हटाएँ?"                        |     |     |
| 12C.8 | Add the 21st address                     | "You can save up to 20 addresses."               | "आप अधिकतम 20 पते सहेज सकते हैं।"       |     |     |

### 12D. Settings, Help, About, Log out

| ID    | Steps                                         | Expected — English                                                                 | Expected — हिन्दी                         | EN  | HI  |
| ----- | --------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- | --- | --- |
| 12D.1 | Settings → App language → switch              | "Language changed"; every screen, tab labels, dates and numbers switch immediately | "भाषा बदल दी गई"                         |     |     |
| 12D.2 | Switch language mid-flow (cart, booking form) | Typed data and cart are kept                                                       | Same                                     |     |     |
| 12D.3 | Help → Call / WhatsApp / Email                | Dialer / WhatsApp / mail app opens with the admin-set contact                      | "कॉल करें", "व्हाट्सऐप पर बात करें", "ईमेल करें"  |     |     |
| 12D.4 | Help → Website / Privacy policy / Terms       | Pages open in browser                                                              | "निजता नीति", "सेवा की शर्तें"               |     |     |
| 12D.5 | No contacts set in admin                      | "Support contact details will be available soon."                                  | "सहायता संपर्क की जानकारी जल्द उपलब्ध होगी।" |     |     |
| 12D.6 | About                                         | App version, environment, server "Connected (vX)", GeoNames credit                 | "जुड़ा हुआ (vX)"                            |     |     |
| 12D.7 | Log out                                       | "Log out?" → back to login                                                         | "लॉग आउट करें?"                            |     |     |
| 12D.8 | Log in as User B on the same phone            | None of User A's profiles, Kundlis, orders, cart or notifications visible          | Same                                     |     |     |

---

## 13. Delete my account

| ID   | Precondition                         | Steps                                          | Expected — English                                                                                        | Expected — हिन्दी                                | EN  | HI  |
| ---- | ------------------------------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --- | --- |
| 13.1 | —                                    | Settings → Delete my account                   | "What is deleted" and "What is kept" explained                                                            | "क्या हटाया जाएगा", "क्या रखा जाएगा"              |     |     |
| 13.2 | Has a paid, unfinished order/booking | Try delete                                     | "Some bookings or orders are still open" with each item listed; tapping one opens it; delete not possible | "कुछ बुकिंग या ऑर्डर अभी पूरे नहीं हुए हैं"               |     |     |
| 13.3 | Nothing open                         | Delete button before ticking the box           | Disabled until "I understand…" is ticked                                                                  | "मैं समझता/समझती हूँ कि…"                           |     |     |
| 13.4 | Nothing open                         | Tick → Delete → confirm                        | "Delete your account?" → "Your account has been deleted." → logged out                                    | "अपना खाता हटाएँ?" → "आपका खाता हटा दिया गया है।" |     |     |
| 13.5 | After 13.4                           | Log in with the same number                    | New, empty account (profile setup again)                                                                  | Same                                            |     |     |
| 13.6 | After 13.4, admin                    | Look at old orders/payments                    | Kept, but without name/phone/address                                                                      | —                                               |     |     |
| 13.7 | Same user logged in on 2 phones      | Delete on phone 1                              | Phone 2 is logged out on next action                                                                      | Same                                            |     |     |
| 13.8 | —                                    | Open `/account-deletion.html` in phone browser | Page in both languages with support contacts                                                              | Same                                            |     |     |

---

## 14. Resilience, offline and app gate

| ID    | Steps                                                        | Expected — English                                                                          | Expected — हिन्दी                               | EN  | HI  |
| ----- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------- | --- | --- |
| 14.1  | Airplane mode, open app                                      | "You are offline. Showing saved information."; cached Home, Kundli, orders show             | "आप ऑफ़लाइन हैं। सहेजी गई जानकारी दिखाई जा रही है।" |     |     |
| 14.2  | Offline, try to save a form                                  | "You are offline. Connect to the internet to save changes."                                 | "आप ऑफ़लाइन हैं। बदलाव सहेजने के लिए इंटरनेट से जुड़ें।"    |     |     |
| 14.3  | Back online                                                  | Banner disappears, data refreshes                                                           | Same                                           |     |     |
| 14.4  | Slow network (2G / weak signal)                              | Loaders, no frozen screens; "Try again" on errors works                                     | "फिर से कोशिश करें"                               |     |     |
| 14.5  | Admin sets minimum version above this build                  | "Update required" screen; "Update now" opens Play Store                                     | "अपडेट ज़रूरी है", "अभी अपडेट करें"                   |     |     |
| 14.6  | Admin turns maintenance on with en/hi messages               | "Under maintenance" with the admin message in app language; off → app opens within a minute | "रखरखाव चल रहा है"                              |     |     |
| 14.7  | Leave app unused > refresh token life (or admin blocks user) | "Your session has expired. Please log in again." → login                                    | "आपका सत्र समाप्त हो गया है…"                     |     |     |
| 14.8  | Payments switched off / Razorpay failing                     | "Online payment is not available right now…"; nothing charged                               | "ऑनलाइन भुगतान अभी उपलब्ध नहीं है…"                |     |     |
| 14.9  | Rotate phone, minimise and restore during forms and payment  | No data lost, no crash                                                                      | Same                                           |     |     |
| 14.10 | Android back button on every screen                          | Goes to previous screen; on Home exits app; never lands on a blank screen                   | Same                                           |     |     |

---

## 15. Hindi-specific and UI polish (run on every screen in Hindi)

| ID    | Check                                                                                                 | Pass / Fail |
| ----- | ----------------------------------------------------------------------------------------------------- | ----------- |
| 15.1  | No English text left on any screen (except brand names: Google Meet, Razorpay, PDF, UPI, GST, IST)    |             |
| 15.2  | Dates, month names, weekdays, "AM/PM", countdowns in Hindi format                                     |             |
| 15.3  | Rupee amounts look right (₹1,999 style), no "NaN" or raw numbers                                      |             |
| 15.4  | Long Hindi words wrap; no clipped buttons, chips, tab labels or headers                               |             |
| 15.5  | Largest phone font size: every screen still readable                                                  |             |
| 15.6  | Error messages, toasts and confirm dialogs in Hindi                                                   |             |
| 15.7  | Push notifications and inbox in Hindi                                                                 |             |
| 15.8  | Kundli PDF, invoice PDF and certificate in Hindi where supported; Devanagari renders (no empty boxes) |             |
| 15.9  | Admin content (horoscope, products, poojas, announcements) shows the Hindi field, not the English one |             |
| 15.10 | Hindi spelling / grammar mistakes — note screen and text                                              |             |
| 15.11 | TalkBack reads buttons and icons with meaningful labels in both languages                             |             |
| 15.12 | Dark mode on the phone: text still readable                                                           |             |

---

## 16. Admin panel (desktop browser, English and Hindi)

Roles: **O** = Owner, **A** = Astrologer.

| ID    | Role | Steps                                                                                              | Expected                                                          | EN  | HI  |
| ----- | ---- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| 16.1  | O/A  | Log in with correct password                                                                       | Dashboard opens                                                   |     |     |
| 16.2  | O/A  | 5 wrong passwords                                                                                  | Locked for 15 min with clear message                              |     |     |
| 16.3  | O    | Reset a locked admin's password                                                                    | Unlocked; can log in                                              |     |     |
| 16.4  | O    | Deactivate an admin who is logged in                                                               | They are signed out on their next click                           |     |     |
| 16.5  | O/A  | Switch admin language                                                                              | Whole panel switches                                              |     |     |
| 16.6  | O    | Dashboard                                                                                          | Revenue and pending orders correct (bookings card is placeholder) |     |     |
| 16.7  | O/A  | Users: search by name/phone, open detail                                                           | Profile, birth profiles, Kundli view                              |     |     |
| 16.8  | O/A  | Block / unblock user                                                                               | Blocked user can't log in (1.14); unblocked can                   |     |     |
| 16.9  | O    | Delete user with open items → then without                                                         | Refused with list → succeeds; hidden for Astrologer               |     |     |
| 16.10 | O/A  | Horoscopes: daily/monthly/yearly calendars                                                         | Days show status (draft / to review / published)                  |     |     |
| 16.11 | O/A  | Edit en + hi text, copy previous, publish now / schedule                                           | App shows the published text (6.4); scheduled appears at its time |     |     |
| 16.12 | O/A  | "To review" queue: edit a section, Regenerate                                                      | Section changes; publish works                                    |     |     |
| 16.13 | O/A  | Astrologer profile: photo upload, bio, languages                                                   | App Consult card updates                                          |     |     |
| 16.14 | O/A  | Consultation types: add / edit price, duration, mode, on/off                                       | App shows changes (7.1, 7.3)                                      |     |     |
| 16.15 | O/A  | Weekly hours, blocked period, rules (notice, cancel, reschedule)                                   | App slots and rules follow (7.2, 7.4, 7.23, 7.25)                 |     |     |
| 16.16 | O/A  | Bookings list + calendar; open detail with Kundli summary                                          | Correct user, time, question                                      |     |     |
| 16.17 | O/A  | Paste Meet link, add notes, Complete, No-show, Cancel                                              | App reflects each (7.18, 7.28); cancel of paid triggers refund    |     |     |
| 16.18 | O    | Shop: add category and product with en/hi text, images, stock, GST, HSN                            | Appears in app in both languages                                  |     |     |
| 16.19 | O    | Orders board: Pack → Ship with courier + tracking → Deliver; cancel + refund; print packing slip   | App updates (8.23, 8.24); slip prints                             |     |     |
| 16.20 | O    | Pooja: catalogue, places, prices, advance %, schedule date + muhurat, complete, upload certificate | App updates (9.12, 9.16)                                          |     |     |
| 16.21 | O    | Payments: list, filter, detail; full refund and part refund                                        | App Payments shows refund (10.4); entry in audit log              |     |     |
| 16.22 | A    | Try refund                                                                                         | Not allowed / hidden                                              |     |     |
| 16.23 | O    | Announcements: compose en/hi, preview, send, history                                               | Push and inbox in each user's language (11.7)                     |     |     |
| 16.24 | O    | Settings: support contacts, links, maintenance, minimum version                                    | App Help and app gate follow (12D.3, 14.5, 14.6)                  |     |     |
| 16.25 | O    | Admin accounts: add, edit role, deactivate                                                         | Works; Astrologer can't see this page                             |     |     |
| 16.26 | O    | Audit log with filters                                                                             | Every admin change and refund above is listed                     |     |     |
| 16.27 | A    | Open owner-only URLs directly (admins, payments refund, settings)                                  | Blocked / not found                                               |     |     |

---

## 17. Known / not built — please don't report these

| Item                                                                 | Status                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| Profile setup "Skip for now" — the screen can come back after a skip | Known bug, being fixed                               |
| Remedies tile on Home ("Soon")                                       | Not built                                            |
| D30 chart; chart / dasha interpretation text; personal remedies      | Waiting for the astrology API                        |
| Payment receipt PDF                                                  | Not built                                            |
| Payments in the web app                                              | Not supported (Android/iOS only)                     |
| Admin dashboard "today's bookings" card                              | Placeholder                                          |
| Admin horoscope version history screen                               | Not built (API only)                                 |
| Shipping (₹99, free from ₹999) and GST/HSN values                    | Placeholders until owner sets them                   |
| Seeded poojas' prices and places                                     | Placeholders                                         |
| Hindi notification wording                                           | Pending astrologer review — do report clear mistakes |
| Automatic horoscope writing on staging                               | No text service connected yet                        |
| GST invoice layout                                                   | Pending accountant review                            |

---

## 18. Bug report template

```text
Bug ID / test case:   e.g. 7.16
Title:                short summary
Device / Android:     e.g. Redmi Note 12, Android 14
App version:          from Profile → About
Language:             English / हिन्दी
User:                 phone (last 4 digits) / guest
Steps:                1. … 2. … 3. …
Expected:             …
Actual:               …
Screenshot / video:   attach
Frequency:            always / sometimes (N of M tries)
```
