<p align="center">
  <img src="docs/icon.png" width="112" alt="MHT → PDF ऐप आइकन">
</p>

<h1 align="center">Simple MHT to PDF converter Desktop</h1>

<p align="center">
  <b>Windows और Linux पर MHT/MHTML वेब आर्काइव को PDF में बदलता है</b><br>
  बैच रूपांतरण · बुकमार्क वाली मर्ज की गई PDF · असली, चुनने योग्य टेक्स्ट · 12 भाषाएँ · ऑफ़लाइन
</p>

<p align="center">
  <a href="LICENSE"><img alt="लाइसेंस: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4">
  <img alt="Linux x86-64" src="https://img.shields.io/badge/Linux-x86--64-FCC624">
  <a href="../../releases/latest"><img alt="संस्करण 5.1" src="https://img.shields.io/badge/Version-5.1-success"></a>
  <img alt="इंटरनेट कनेक्शन की ज़रूरत नहीं" src="https://img.shields.io/badge/Internet-not%20required-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <b>हिन्दी</b>
</p>

---

**MHT → PDF** सहेजे गए वेब पेजों (`.mht`, `.mhtml`) को PDF में बदलता है: हर फ़ाइल की अलग PDF, बुकमार्क वाली एक मर्ज की गई PDF, या दोनों एक साथ। सब कुछ आपके कंप्यूटर पर होता है। PDF में असली, चुनने योग्य टेक्स्ट रहता है, जो Xodo जैसे रीडिंग मोड में भी काम करता है। यह Android ऐप [Simple MHT to PDF converter](../../../Simple-MHT-to-PDF-converter) का डेस्कटॉप संस्करण है।

**डाउनलोड:** इंस्टॉलर, `.deb` पैकेज और AppImage [रिलीज़ पेज](../../releases/latest) पर हैं। 64-बिट Windows 10/11 या 64-बिट Linux डेस्कटॉप आवश्यक है।

<p align="center">
  <img src="docs/screenshots/hi/main-screen.png" width="49%" alt="कार्य पूरा होने के बाद मुख्य विंडो">
  <img src="docs/screenshots/hi/saved-pdfs.png" width="49%" alt="सहेजी गई PDF की सूची">
  <img src="docs/screenshots/hi/settings.png" width="49%" alt="भाषा और डिबग लॉग वाली सेटिंग्स">
  <img src="docs/screenshots/hi/language-selection.png" width="49%" alt="पहली बार शुरू करने पर भाषा का चुनाव">
</p>

## सुविधाएँ

- **फ़ाइलें जोड़ना:** एक-एक करके या एक साथ कई, फ़ोल्डर से (चाहें तो सबफ़ोल्डर सहित), खींचकर छोड़ने से, “इसके साथ खोलें” से या Markdown फ़ाइल सूची से। डुप्लिकेट छोड़ दिए जाते हैं। क्रम बदला जा सकता है; मर्ज की गई PDF के अध्याय इसी क्रम में होते हैं।
- **आउटपुट** एक तय डिफ़ॉल्ट फ़ोल्डर में या हर इनपुट फ़ाइल के पास। मौजूदा फ़ाइलें कभी नहीं बदली जातीं; नई PDF को नंबर मिल जाता है।
- **प्रगति** प्रतिशत में, बीते और अनुमानित शेष समय के साथ, टास्कबार पर भी।
- **बैकग्राउंड में काम:** कार्य के दौरान विंडो बंद करने पर वह जारी रह सकता है; पूरा होने पर सूचना मिलती है। रद्द किया गया या कंप्यूटर बंद होने से रुका कार्य **जारी रखा** जा सकता है, और पूरी हो चुकी फ़ाइलें छोड़ दी जाती हैं।
- **Word और दूसरे प्रोग्रामों के आर्काइव:** जिन चित्रों को Chromium उनके `file:` पतों के कारण आम तौर पर नहीं दिखाता, वे PDF में दिखते हैं। Unix लाइन एंडिंग वाले आर्काइव भी काम करते हैं।
- **12 भाषाएँ:** अंग्रेज़ी, जर्मन, चीनी (सरलीकृत), हिन्दी, स्पेनिश, फ़्रेंच, अरबी, बांग्ला, पुर्तगाली, रूसी, उर्दू और लक्ज़मबर्गिश। पहली बार शुरू होने पर ऐप भाषा पूछता है।

## इंस्टॉल करना

| सिस्टम | फ़ाइल |
|---|---|
| Windows 10/11 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Windows-x64-Setup.exe` |
| Debian, Ubuntu, Linux Mint | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb` |
| कोई भी दूसरा डिस्ट्रीब्यूशन | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage` |

**Windows:** सेटअप फ़ाइल चलाएँ। यह मौजूदा उपयोगकर्ता के लिए एडमिनिस्ट्रेटर अधिकारों के बिना इंस्टॉल होती है। इंस्टॉलर पर डिजिटल हस्ताक्षर नहीं है, इसलिए SmartScreen चेतावनी दिखा सकता है (“More info” → “Run anyway”)।

**Debian, Ubuntu, Linux Mint:**

```bash
sudo apt install ./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb
```

**AppImage:**

```bash
chmod +x Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
```

रिलीज़ पेज पर `SHA256SUMS.txt` में सभी फ़ाइलों के चेकसम हैं।

## Markdown फ़ाइल सूची

पथ आपके चुने हुए फ़ोल्डर के सापेक्ष होते हैं। खाली चेकबॉक्स छोड़ दिए जाते हैं:

```markdown
- [x] रिपोर्ट.mht
- [लेख](सबफ़ोल्डर/लेख.mhtml)
- [ ] यह-नहीं.mht
```

## डिबग लॉग

पहली बार शुरू होने के बाद पहले 24 घंटे लॉग चालू रहता है, उसके बाद हर बार शुरू होने पर केवल पहले मिनट में। सेटिंग्स में इसे स्थायी रूप से चालू किया जा सकता है या दूसरी अवधि चुनी जा सकती है। लॉग चालू रहते शुरू हुआ कार्य ख़त्म होने तक लॉग होता है। 30 दिन से पुराने लॉग अपने-आप हट जाते हैं। इनमें फ़ाइलों और फ़ोल्डरों के नाम हो सकते हैं, इसलिए साझा करने से पहले लॉग देख लें।

## गोपनीयता

ऐप कहीं कुछ नहीं भेजता। आर्काइव एक अलग-थलग विंडो में JavaScript और नेटवर्क एक्सेस के बिना खुलते हैं, इसलिए वेब पेज इंटरनेट से ट्रैकर या दूसरी सामग्री लोड नहीं कर सकते।

सेटिंग्स, लॉग और अधूरे कार्य `%APPDATA%\MHT-PDF` (Windows) या `~/.config/MHT-PDF` (Linux) में रहते हैं।

## रीडिंग मोड का सुधार कैसे काम करता है

Chromium वैरिएबल फ़ॉन्ट, कई एशियाई फ़ॉन्ट और इमोजी को Type 3 फ़ॉन्ट के रूप में एम्बेड करता है, जिनके कैरेक्टर कोड आंतरिक ग्लिफ़ नंबर होते हैं। जो रीडर ToUnicode तालिका पर ध्यान नहीं देते, वे खिसके हुए अक्षर दिखाते हैं, जैसे `Welche` की जगह `<JQHMJ`। प्रिंट के बाद ऐप इन फ़ॉन्ट को दोबारा एन्कोड करता है: जहाँ संभव हो, हर कोड असली अक्षर होता है, मानक ग्लिफ़ नाम और नई ToUnicode तालिका के साथ। पेज बिल्कुल पहले जैसे दिखते हैं।

## सोर्स कोड से बनाना

Node.js 22.12 या नया संस्करण आवश्यक है।

```bash
npm ci
npm start               # ऐप शुरू करें
xvfb-run -a npm test    # सभी टेस्ट; डेस्कटॉप पर xvfb-run के बिना
npm run dist            # पैकेज dist/ में
```

Linux पर `npm run dist` दोनों सिस्टम के पैकेज बनाता है, Windows पर Windows इंस्टॉलर।

## ज्ञात सीमाएँ

- बिना टेक्स्ट वाले पेज, जैसे केवल एक चित्र वाला पेज, को टेक्स्ट लेयर नहीं मिलती; OCR शामिल नहीं है।
- काग़ज़ का आकार A4 है, हाशिया 5 मिमी।
- पैकेज Ubuntu 24.04 पर जाँचे गए हैं। Windows इंस्टॉलर में वही प्रोग्राम कोड है, लेकिन उसे Linux पर बनाया गया है; समस्याएँ कृपया [Issues](../../issues) में बताएँ।
- कुछ Linux डेस्कटॉप, जैसे बिना एक्सटेंशन वाला GNOME, ट्रे आइकन नहीं दिखाते। बैकग्राउंड में चल रही विंडो वापस लाने के लिए ऐप दोबारा शुरू करें।
- अनुवाद AI की मदद से बनाए गए हैं। सुधारों का स्वागत है।

## लाइसेंस

Apache लाइसेंस 2.0, देखें [LICENSE](LICENSE) और [NOTICE](NOTICE)। शामिल घटकों (Electron/Chromium, pdf-lib, pdf.js, Adobe Glyph List) के लाइसेंस [licenses/](licenses/) में हैं।

बदलाव: [CHANGELOG.md](CHANGELOG.md) (अंग्रेज़ी में)
