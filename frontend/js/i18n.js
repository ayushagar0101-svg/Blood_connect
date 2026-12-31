/**
 * BloodConnect Phase 14: Bilingual Engine (English / Hindi) & PWA Bootstrapper
 * Uses strictly monochromatic Font Awesome icons
 */
const i18n = {
    STORAGE_KEY: 'bloodconnect_lang',

    translations: {
        en: {
            heroTitle: 'Emergency Blood Donor Finder',
            heroSubtitle: 'Connecting eligible voluntary donors with families and hospitals using clinically verified matching rules and real-time proximity mapping.',
            heroRaiseRequest: 'Raise Emergency Blood Request',
            heroMyRequests: 'My Requests',
            heroCampsBanks: 'Camps & Blood Banks',
            searchTitle: 'Proximity & Compatibility Donor Search',
            searchSubtitle: 'Search clinically compatible donors by distance radius using the Haversine formula and interactive map.',
            btnUseGps: 'Use My Current GPS',
            lblPatientBloodGroup: 'Patient Blood Group *',
            lblComponentNeeded: 'Component Needed',
            lblDistanceRadius: 'Distance Radius',
            lblCityOptional: 'City / Area (Optional)',
            btnFindDonors: 'Find Nearest Compatible Donors',
            directoryTitle: 'Compatible Donors Directory',
            donorPortalTitle: 'Donor Portal & Profile',
            donorPortalSubtitle: 'Manage your blood component preferences, GPS availability, and medical donation eligibility.',
            incomingRequestsTitle: 'Incoming Emergency Blood Requests Near You',
            impactBadgesTitle: 'Impact, Milestone Badges & Honors',
            donationHistoryTitle: 'Verified Donation History',
            createRequestTitle: 'Raise Emergency Blood Request',
            myRequestsTitle: 'My Emergency Blood Requests',
            campsTitle: 'Blood Donation Camps & Blood Banks',
            campsSubtitle: 'Find upcoming community blood drives, pledge your attendance, or contact 24x7 licensed regional blood banks.',
            btnHostCamp: 'Host a Donation Camp',
            loginTitle: 'Welcome Back',
            loginSubtitle: 'Sign in to your BloodConnect account with your email.',
            registerTitle: 'Join BloodConnect',
            registerSubtitle: 'Register as a voluntary donor, hospital, or emergency requester.',
            leaderboardTitle: 'Community Blood Heroes Leaderboard',
            verifyCertTitle: 'Verify Donation Certificate',
            navHome: 'Home',
            navSignIn: 'Sign In',
            navRegister: 'Register',
            footerText: 'BloodConnect © 2026 | Saving Lives Together | PWA Offline Ready'
        },
        hi: {
            heroTitle: 'आपातकालीन रक्तदाता खोजक',
            heroSubtitle: 'चिकित्सकीय रूप से सत्यापित मिलान नियमों और रियल-टाइम लोकेशन मैप के माध्यम से परिवारों और अस्पतालों को स्वैच्छिक रक्तदाताओं से जोड़ना।',
            heroRaiseRequest: 'आपातकालीन रक्त अनुरोध करें',
            heroMyRequests: 'मेरे रक्त अनुरोध',
            heroCampsBanks: 'रक्तदान शिविर और ब्लड बैंक',
            searchTitle: 'नजदीकी और संगत रक्तदाता खोजें',
            searchSubtitle: 'दूरी के दायरे (हैवरसाइन फॉर्मूला) और इंटरेक्टिव मैप के माध्यम से संगत रक्तदाता खोजें।',
            btnUseGps: 'मेरा वर्तमान GPS उपयोग करें',
            lblPatientBloodGroup: 'रोगी का रक्त समूह *',
            lblComponentNeeded: 'आवश्यक रक्त घटक',
            lblDistanceRadius: 'दूरी का दायरा',
            lblCityOptional: 'शहर / क्षेत्र (वैकल्पिक)',
            btnFindDonors: 'नजदीकी संगत रक्तदाता खोजें',
            directoryTitle: 'संगत रक्तदाताओं की सूची',
            donorPortalTitle: 'रक्तदाता पोर्टल और प्रोफ़ाइल',
            donorPortalSubtitle: 'अपनी रक्तदान प्राथमिकताएं, GPS उपलब्धता और चिकित्सा पात्रता प्रबंधित करें।',
            incomingRequestsTitle: 'आपके नजदीक आपातकालीन रक्त अनुरोध',
            impactBadgesTitle: 'प्रभाव, माइलस्टोन बैज और सम्मान',
            donationHistoryTitle: 'सत्यापित रक्तदान इतिहास',
            createRequestTitle: 'आपातकालीन रक्त अनुरोध दर्ज करें',
            myRequestsTitle: 'मेरे आपातकालीन रक्त अनुरोध',
            campsTitle: 'रक्तदान शिविर और ब्लड बैंक निर्देशिका',
            campsSubtitle: 'आगामी सामुदायिक रक्तदान शिविर खोजें, उपस्थिति दर्ज करें या 24x7 लाइसेंस प्राप्त ब्लड बैंकों से संपर्क करें।',
            btnHostCamp: 'रक्तदान शिविर आयोजित करें',
            loginTitle: 'पुनः स्वागत है',
            loginSubtitle: 'अपने ईमेल से BloodConnect खाते में साइन इन करें।',
            registerTitle: 'BloodConnect से जुड़ें',
            registerSubtitle: 'स्वैच्छिक रक्तदाता, अस्पताल या आपातकालीन अनुरोधकर्ता के रूप में पंजीकरण करें।',
            leaderboardTitle: 'सामुदायिक रक्त वीर लीडरबोर्ड',
            verifyCertTitle: 'रक्तदान प्रमाणपत्र सत्यापित करें',
            navHome: 'होम',
            navSignIn: 'साइन इन',
            navRegister: 'पंजीकरण करें',
            footerText: 'BloodConnect © 2026 | जीवन रक्षक नेटवर्क | PWA ऑफ़लाइन तैयार'
        }
    },

    getLang() {
        const saved = localStorage.getItem(this.STORAGE_KEY);
        return saved === 'hi' ? 'hi' : 'en';
    },

    setLang(lang) {
        const nextLang = lang === 'hi' ? 'hi' : 'en';
        localStorage.setItem(this.STORAGE_KEY, nextLang);
        this.applyTranslations(nextLang);
        this.updateToggleButton(nextLang);
    },

    toggleLang() {
        const current = this.getLang();
        this.setLang(current === 'en' ? 'hi' : 'en');
    },

    applyTranslations(lang) {
        const dict = this.translations[lang] || this.translations.en;
        document.documentElement.lang = lang;

        document.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.getAttribute('data-i18n');
            if (!dict[key]) return;

            // Preserve leading icon element if present
            const icon = el.querySelector('i');
            if (icon) {
                el.innerHTML = '';
                el.appendChild(icon);
                el.appendChild(document.createTextNode(' ' + dict[key]));
            } else {
                el.textContent = dict[key];
            }
        });
    },

    updateToggleButton(lang) {
        const btn = document.getElementById('btnLangToggle');
        if (!btn) return;
        btn.innerHTML = lang === 'hi'
            ? '<i class="fa-solid fa-language"></i> हिं / EN'
            : '<i class="fa-solid fa-language"></i> EN / हिं';
        btn.title = lang === 'hi' ? 'Switch to English' : 'हिन्दी में बदलें';
    },

    injectNavbarControls() {
        const navContainer = document.querySelector('.nav-container');
        if (!navContainer || document.getElementById('btnLangToggle')) return;

        // Place right group or create one cleanly
        let rightSlot = navContainer.lastElementChild;
        if (!rightSlot || rightSlot.classList.contains('brand')) {
            rightSlot = document.createElement('div');
            rightSlot.style.cssText = 'display: flex; align-items: center; gap: 10px;';
            navContainer.appendChild(rightSlot);
        }

        const langBtn = document.createElement('button');
        langBtn.type = 'button';
        langBtn.id = 'btnLangToggle';
        langBtn.className = 'lang-toggle-btn';
        langBtn.addEventListener('click', () => this.toggleLang());
        rightSlot.prepend(langBtn);

        const installBtn = document.createElement('button');
        installBtn.type = 'button';
        installBtn.id = 'btnPwaInstall';
        installBtn.className = 'pwa-install-btn';
        installBtn.style.display = 'none';
        installBtn.innerHTML = '<i class="fa-solid fa-download"></i> Install App';
        rightSlot.prepend(installBtn);

        this.updateToggleButton(this.getLang());
    },

    initOfflineBanner() {
        let banner = document.getElementById('offlineNetworkBanner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'offlineNetworkBanner';
            banner.className = 'offline-banner';
            banner.innerHTML = '<i class="fa-solid fa-wifi"></i> Offline Mode: Showing cached BloodConnect app shell. Live API features will resume when reconnected.';
            document.body.prepend(banner);
        }

        const syncOnlineState = () => {
            banner.style.display = navigator.onLine ? 'none' : 'flex';
        };
        window.addEventListener('online', syncOnlineState);
        window.addEventListener('offline', syncOnlineState);
        syncOnlineState();
    },

    initPwa() {
        // Register Service Worker on HTTP/HTTPS origins
        if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
            navigator.serviceWorker.register('/sw.js').catch((err) => {
                console.warn('Service worker registration note:', err.message);
            });
        }

        // Capture install prompt for standalone PWA installation
        let deferredPrompt = null;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            const installBtn = document.getElementById('btnPwaInstall');
            if (installBtn) {
                installBtn.style.display = 'inline-flex';
                installBtn.onclick = async () => {
                    if (!deferredPrompt) return;
                    deferredPrompt.prompt();
                    await deferredPrompt.userChoice;
                    deferredPrompt = null;
                    installBtn.style.display = 'none';
                };
            }
        });
    },

    init() {
        this.injectNavbarControls();
        this.applyTranslations(this.getLang());
        this.initOfflineBanner();
        this.initPwa();
    }
};

document.addEventListener('DOMContentLoaded', () => {
    i18n.init();
});
