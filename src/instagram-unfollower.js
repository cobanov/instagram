(() => {
  "use strict";

  if (location.hostname !== "www.instagram.com") {
    alert("Open https://www.instagram.com first, then paste this script again.");
    return;
  }

  const APP_ID = "iu-app";
  const VERSION = "2.5.2";
  const CLEANUP_EVENT = "iu-cleanup";
  const STYLE_ID = "iu-style";
  const STORAGE_KEY = "iu_state_v3";
  const CHECKPOINT_KEY = "iu_scan_v1";
  const CHECKPOINT_TTL = 24 * 60 * 60 * 1000;
  /* The last finished result, so opening the panel again the same day costs
     Instagram no requests. Older than a day it is too stale to unfollow from. */
  const LAST_SCAN_KEY = "iu_last_scan_v1";
  const IG_APP_ID = "936619743392459";
  /* Used only when the page's own value cannot be read (see igHeaders).
     Instagram changes this number now and then; it is ASBD_ID in the
     BDHeaderConfig module of instagram.com's scripts. */
  const IG_ASBD_ID = "359341";
  const WWW_CLAIM_KEY = "www-claim-v2";
  /* The persisted query behind instagram.com's own Unfollow button. Instagram
     can rotate the doc id on a deploy; if unfollows fail with a GraphQL error,
     copy the new one from the button's /api/graphql request in DevTools. */
  const UNFOLLOW_DOC_ID = "27789106940691111";
  const UNFOLLOW_FRIENDLY_NAME = "usePolarisUnfollowMutation";

  const DEFAULT_TIMINGS = {
    scanDelayMin: 1000,
    scanDelayMax: 1300,
    scanPauseEveryPages: 7,
    scanPauseMs: 10000,
    usersPerRequest: 200,
    unfollowDelayMin: 4000,
    unfollowDelayMax: 4800,
    unfollowPauseEvery: 5,
    unfollowPauseMs: 300000
  };
  const SCAN_MICRO_DELAY_MIN = 500;
  const SCAN_MICRO_DELAY_MAX = 2000;
  const SCAN_PAUSE_JITTER_MS = 5000;

  const PROGRESS_TITLE_ID = "iu-progress-title";
  const PANEL_WIDTH = 380;
  const PANEL_MARGIN = 18;
  const MAX_RETRIES = 3;
  const MAX_EMPTY_PAGES = 10;
  /* An HTML document on HTTP 200 is usually a blip, a challenge, or a short
     limit, not a finished list. Try a few times before pausing the scan. The
     limit needs a real pause, so those waits are long (upstream #372); a login
     or challenge page needs the user, so it is reported within seconds. */
  const HTML_REPLY_WAITS = [30000, 60000, 90000];
  const HTML_SIGN_IN_WAITS = [2000, 4000, 8000];
  /* How long Resume sends nothing after Instagram told the scan to back off,
     by error kind; asking again sooner only gets refused and can escalate. An
     HTML page in place of the list is that too: one user who resumed into it
     could not open their follower list in the app until the next day. */
  const COOLDOWN_MS = { gap: 3 * 60 * 60 * 1000, blocked: 3 * 60 * 60 * 1000, html: 3 * 60 * 60 * 1000, rate: 60 * 60 * 1000 };
  /* Instagram serves the follower list 25 accounts a page whatever count asks
     for, which makes it the expensive list on a large account. The following
     list honours count up to 200 (both measured October 2026). */
  const FOLLOWER_PAGE_SIZE = 25;

  const I18N = {
    en: {
      title: "Instagram Unfollower",
      subtitle: "See who doesn't follow you back",
      welcomeTitle: "Ready when you are",
      welcomeBody: "The scan reads your two counts and takes the way that costs Instagram fewer requests: load your followers and compare, or ask about each account you follow. Non-followers appear as they are found. Nothing is changed on your account during the scan.",
      scanBtn: "Scan now",
      scanning: "Scanning",
      loadingFollowing: "Step 2 of 2: checking the people you follow",
      loadingFollowers: "Step 1 of 2: loading your followers",
      loadingFollowingFirst: "Step 1 of 2: loading the people you follow",
      checkingEach: "Step 2 of 2: asking Instagram about each account you follow",
      liveFound: "Found so far: {count}",
      liveWaiting: "Non-followers will appear here as soon as your followers are loaded.",
      liveWaitingCheck: "Non-followers will appear here as each account you follow is checked.",
      liveHint: "You can select accounts now. Unfollowing opens when the scan finishes.",
      liveHintGap: "Your follower list may be incomplete, so unfollowing stays off for this scan.",
      emptyPages: "Instagram keeps sending empty pages in your follower list.",
      resumeAfter: "Resume after {time}; requests sent sooner would only be refused again. For results right away, use the data file method at instagram.cobanov.dev/export.",
      gapNotice: "Instagram sent some pages of your follower list empty, so the list may be incomplete and someone here may actually follow you. Unfollowing is off for this scan. For exact results, use the data file method at instagram.cobanov.dev/export.",
      showLastScan: "Show last result ({count}, {age})",
      lastScanNotice: "This list is from a scan {age}. Rescan for the current state.",
      rescan: "Rescan",
      paused: "Paused",
      pause: "Pause",
      resume: "Resume",
      cancel: "Cancel",
      ofTotal: "{current} of {total}",
      ofUnknown: "{current} so far",
      countFollowers: "{current} followers loaded",
      countFollowing: "{current} accounts checked",
      scanCompletedToast: "{count} non-followers found",
      scanFailed: "Scan failed",
      retry: "Try again",
      goBack: "Back to results",
      search: "Search by name or username",
      filterVerified: "Verified",
      filterPrivate: "Private",
      filterNoAvatar: "No profile picture",
      filterShowHidden: "Hidden users",
      foundCount: "{count} non-followers",
      foundOne: "1 non-follower",
      foundNone: "Nice — everyone you follow follows you back.",
      noMatches: "No users match your filters.",
      hide: "Hide",
      unhide: "Unhide",
      hideTooltip: "Hide from this list",
      unhideTooltip: "Show again",
      openProfile: "Open profile",
      copy: "Copy",
      copyAll: "Copy all",
      copiedToast: "Copied {count} usernames",
      selectAll: "Select all",
      selectNone: "Clear",
      selectedCount: "{count} selected",
      unfollow: "Unfollow",
      unfollowConfirmTitle: "Unfollow {count} users?",
      unfollowConfirmBody: "This will run slowly to protect your account from rate limiting. You can pause at any time, but already-completed unfollows cannot be reversed from this tool.",
      unfollowConfirmBtn: "Yes, unfollow {count}",
      unfollowing: "Unfollowing",
      currently: "Currently",
      unfollowTime: "{elapsed} elapsed · about {left} left · about {total} in all",
      unfollowTimeDone: "Took {elapsed}",
      durationHours: "{hours} h {minutes} min",
      durationMinutes: "{minutes} min",
      durationSeconds: "{seconds} s",
      nextActionIn: "Next action in {seconds}s",
      cooldownIn: "Cooldown — {seconds}s",
      scanPause: "Long pause — {seconds}s",
      unfollowDoneTitle: "Done",
      unfollowDoneBody: "{ok} unfollowed, {fail} failed",
      unfollowBlocked: "Instagram blocked this action, so {count} remaining users were skipped. Wait a few hours before trying again.",
      settings: "Settings",
      settingsTitle: "Timing settings",
      settingsBody: "Lower delays make Instagram more likely to throttle or block your account. Keep these conservative.",
      minScanDelay: "Min scan delay (ms)",
      maxScanDelay: "Max scan delay (ms)",
      scanPauseEvery: "Long pause every N pages",
      scanPauseLength: "Long pause length (ms)",
      usersPerRequest: "Users requested per page",
      minUnfollowDelay: "Min unfollow delay (ms)",
      maxUnfollowDelay: "Max unfollow delay (ms)",
      unfollowPauseEvery: "Cooldown every N unfollows",
      unfollowPauseLength: "Cooldown length (ms)",
      restoreDefaults: "Restore defaults",
      save: "Save",
      saved: "Settings saved",
      cookieMissing: "Could not read your login cookie. Make sure you are signed in.",
      csrfMissing: "Could not read csrftoken cookie.",
      requestFailed: "Request failed: {status}",
      tooManyRequests: "Instagram is limiting requests for this account. You were not signed out, and signing out and back in does not lift it; only waiting does.",
      sessionExpired: "Instagram signed you out. Sign in again, paste the script again and press Resume. The scan continues where it stopped.",
      signedOutAgain: "Instagram signed you out again within the hour. That is how it holds back an account that sends many requests, so the scan waits before it tries again.",
      autoResume: "If this tab stays open, the scan continues by itself at {time}.",
      htmlInterrupted: "Instagram sent a page instead of your list, again after a few tries. It is holding back list requests for this account for a while: you may not be able to open your follower list in the app either, and if it signed you out, sign in again. Your progress is saved.",
      detailLabel: "Detail",
      scanBlocked: "Instagram temporarily refused list requests for this account.",
      networkError: "The connection dropped. Check the network and press Resume.",
      keepTabVisible: "Keep this tab in front. Chrome slows background tabs down to one step per minute.",
      resumeScan: "Resume scan",
      resumeScanAt: "Resume after {time}",
      listBtn: "Unfollow from a list",
      listTitle: "Unfollow from a list",
      listBody: "Paste usernames, one per line: the list from instagram.cobanov.dev/export, or one you copied from an earlier scan. Nothing is scanned. Right before each unfollow the account is looked up among the people you follow, and skipped if you do not follow it. Who follows you back is not checked, so paste only accounts you want to unfollow.",
      listShow: "Show list",
      listEmpty: "No usernames found in what you pasted.",
      listNotice: "This is the list you pasted, not a scan. It was not checked for who follows you back.",
      listCount: "{count} accounts",
      notFollowing: "You do not follow this account",
      lookupFailed: "Could not look this account up in the people you follow",
      startOver: "Start over",
      resumeHint: "A previous scan stopped partway. Continue from there instead of starting again.",
      partialTitle: "Scan stopped partway",
      partialBody: "{loaded} of the accounts you follow were checked. The non-followers below are confirmed; resume to check the rest. Your progress is saved.",
      incompleteList: "Instagram returned an incomplete list ({loaded} of {total}). No non-follower results can be confirmed. Your progress is saved; wait before resuming.",
      limitedList: "Instagram is limiting this list. No non-follower results can be confirmed. Wait before trying again.",
      scanNotice: "Large accounts can take 20 minutes or more. Instagram may still interrupt a scan. If it does, wait before resuming; repeating the scan immediately can prolong restrictions.",
      close: "Close",
      langSwitch: "Switch to Turkish",
      minimize: "Minimize",
      expand: "Expand",
      langCode: "TR",
      pillScanning: "Scanning {current}/{total}",
      pillUnfollowing: "Unfollowing {current}/{total}",
      pillResults: "{count} non-followers",
      pillIdle: "Open"
    },
    tr: {
      title: "Instagram Takip Etmeyenler",
      subtitle: "Geri takip etmeyenleri gör",
      welcomeTitle: "Hazır olduğunda başlat",
      welcomeBody: "Tarama takipçi ve takip sayını okur, Instagram'a daha az istek atan yolu seçer: takipçilerini yükleyip karşılaştırmak ya da takip ettiğin her hesabı tek tek sormak. Takip etmeyenler bulundukça listede belirir. Tarama sırasında hesabında hiçbir şey değişmez.",
      scanBtn: "Taramayı başlat",
      scanning: "Taranıyor",
      loadingFollowing: "Adım 2/2: Takip ettiklerin kontrol ediliyor",
      loadingFollowers: "Adım 1/2: Takipçilerin yükleniyor",
      loadingFollowingFirst: "Adım 1/2: Takip ettiklerin yükleniyor",
      checkingEach: "Adım 2/2: Takip ettiğin her hesap tek tek soruluyor",
      liveFound: "Şu ana kadar bulunan: {count}",
      liveWaiting: "Takipçilerin yüklenir yüklenmez takip etmeyenler burada belirecek.",
      liveWaitingCheck: "Takip ettiğin hesaplar tek tek kontrol edildikçe takip etmeyenler burada belirecek.",
      liveHint: "Hesapları şimdiden seçebilirsin. Takibi bırakma tarama bitince açılır.",
      liveHintGap: "Takipçi listen eksik olabilir, bu yüzden bu taramada takibi bırakma kapalı.",
      emptyPages: "Instagram takipçi listende üst üste boş sayfalar gönderiyor.",
      resumeAfter: "Devam etmek için saat {time} sonrasını bekle; daha önce gönderilen istekler yine reddedilir. Hemen sonuç istersen instagram.cobanov.dev/export adresindeki veri dosyası yöntemini kullan.",
      gapNotice: "Instagram takipçi listenin bazı sayfalarını boş gönderdi. Liste eksik olabilir, yani burada görünen biri seni aslında takip ediyor olabilir. Bu yüzden bu taramada takibi bırakma kapalı. Kesin sonuç için instagram.cobanov.dev/export adresindeki veri dosyası yöntemini kullan.",
      showLastScan: "Son sonucu göster ({count} kişi, {age})",
      lastScanNotice: "Bu liste {age} yapılan taramadan. Güncel durum için yeniden tara.",
      rescan: "Yeniden tara",
      paused: "Duraklatıldı",
      pause: "Duraklat",
      resume: "Devam et",
      cancel: "İptal",
      ofTotal: "{current} / {total}",
      ofUnknown: "Şu ana kadar {current}",
      countFollowers: "{current} takipçi yüklendi",
      countFollowing: "{current} hesap kontrol edildi",
      scanCompletedToast: "{count} takip etmeyen bulundu",
      scanFailed: "Tarama başarısız",
      retry: "Tekrar dene",
      goBack: "Sonuçlara dön",
      search: "İsim veya kullanıcı adı ara",
      filterVerified: "Onaylı",
      filterPrivate: "Gizli",
      filterNoAvatar: "Profil resmi yok",
      filterShowHidden: "Gizlenen kullanıcılar",
      foundCount: "{count} takip etmeyen",
      foundOne: "1 takip etmeyen",
      foundNone: "Harika — takip ettiğin herkes seni takip ediyor.",
      noMatches: "Filtrelerinle eşleşen kullanıcı yok.",
      hide: "Gizle",
      unhide: "Göster",
      hideTooltip: "Bu listeden gizle",
      unhideTooltip: "Tekrar göster",
      openProfile: "Profili aç",
      copy: "Kopyala",
      copyAll: "Tümünü kopyala",
      copiedToast: "{count} kullanıcı adı kopyalandı",
      selectAll: "Tümünü seç",
      selectNone: "Temizle",
      selectedCount: "{count} seçili",
      unfollow: "Takibi bırak",
      unfollowConfirmTitle: "{count} kullanıcının takibi bırakılsın mı?",
      unfollowConfirmBody: "Hesabını korumak için işlem yavaş çalışır. İstediğin zaman duraklatabilirsin, ama tamamlanan işlemler bu araçtan geri alınamaz.",
      unfollowConfirmBtn: "Evet, {count} kişiyi bırak",
      unfollowing: "Takip bırakılıyor",
      currently: "Şu an",
      unfollowTime: "{elapsed} geçti · yaklaşık {left} kaldı · toplam yaklaşık {total}",
      unfollowTimeDone: "{elapsed} sürdü",
      durationHours: "{hours} sa {minutes} dk",
      durationMinutes: "{minutes} dk",
      durationSeconds: "{seconds} sn",
      nextActionIn: "Sonraki işlem {seconds} sn sonra",
      cooldownIn: "Mola — {seconds} sn",
      scanPause: "Uzun mola — {seconds} sn",
      unfollowDoneTitle: "Tamamlandı",
      unfollowDoneBody: "{ok} başarılı, {fail} başarısız",
      unfollowBlocked: "Instagram bu işlemi engelledi, kalan {count} kişi atlandı. Tekrar denemeden önce birkaç saat bekle.",
      settings: "Ayarlar",
      settingsTitle: "Hız ayarları",
      settingsBody: "Düşük gecikmeler Instagram'ın hesabını kısıtlamasına neden olabilir. Yavaş tut.",
      minScanDelay: "Min tarama gecikmesi (ms)",
      maxScanDelay: "Maks tarama gecikmesi (ms)",
      scanPauseEvery: "Her N sayfada uzun mola",
      scanPauseLength: "Uzun mola süresi (ms)",
      usersPerRequest: "Sayfa başına istenen kullanıcı",
      minUnfollowDelay: "Min takip bırakma gecikmesi (ms)",
      maxUnfollowDelay: "Maks takip bırakma gecikmesi (ms)",
      unfollowPauseEvery: "Her N takip bırakmada mola",
      unfollowPauseLength: "Mola süresi (ms)",
      restoreDefaults: "Varsayılana dön",
      save: "Kaydet",
      saved: "Ayarlar kaydedildi",
      cookieMissing: "Giriş çerezi okunamadı. Giriş yaptığından emin ol.",
      csrfMissing: "csrftoken çerezi okunamadı.",
      requestFailed: "İstek başarısız: {status}",
      tooManyRequests: "Instagram bu hesabın isteklerini sınırlıyor. Oturumun kapanmadı; çıkış yapıp tekrar girmek bunu kaldırmaz, yalnızca beklemek işe yarar.",
      sessionExpired: "Instagram oturumunu kapattı. Tekrar giriş yap, kodu yeniden yapıştır ve Devam et'e bas. Tarama kaldığı yerden sürer.",
      signedOutAgain: "Instagram bir saat içinde oturumunu yine kapattı. Çok istek gönderen hesabı böyle yavaşlatıyor; tarama tekrar denemeden önce bekler.",
      autoResume: "Bu sekme açık kalırsa tarama saat {time} olunca kendiliğinden devam eder.",
      htmlInterrupted: "Instagram birkaç denemede de liste yerine bir sayfa gönderdi. Bu hesabın liste isteklerini bir süreliğine geri çeviriyor: uygulamada takipçi listeni de açamayabilirsin, oturumun kapandıysa tekrar giriş yap. İlerlemen kaydedildi.",
      detailLabel: "Detay",
      scanBlocked: "Instagram bu hesap için liste isteklerini geçici olarak reddetti.",
      networkError: "Bağlantı koptu. Ağı kontrol et ve Devam et'e bas.",
      keepTabVisible: "Bu sekmeyi önde tut. Chrome arka plandaki sekmeleri dakikada bir adıma yavaşlatır.",
      resumeScan: "Taramaya devam et",
      resumeScanAt: "Saat {time} sonrası devam et",
      listBtn: "Listeden takibi bırak",
      listTitle: "Listeden takibi bırak",
      listBody: "Kullanıcı adlarını her satıra bir tane gelecek şekilde yapıştır: instagram.cobanov.dev/export'tan çıkan liste ya da önceki bir taramadan kopyaladığın liste. Tarama yapılmaz. Her hesap, takibi bırakılmadan hemen önce takip ettiklerin arasında aranır; takip etmiyorsan atlanır. Seni geri takip edip etmediğine bakılmaz, o yüzden yalnızca takibi bırakmak istediğin hesapları yapıştır.",
      listShow: "Listeyi göster",
      listEmpty: "Yapıştırdığın metinde kullanıcı adı bulunamadı.",
      listNotice: "Bu, taramadan değil senin yapıştırdığın listeden geliyor. Seni geri takip edenler ayıklanmadı.",
      listCount: "{count} hesap",
      notFollowing: "Bu hesabı takip etmiyorsun",
      lookupFailed: "Bu hesap takip ettiklerin arasında aranamadı",
      startOver: "Baştan başla",
      resumeHint: "Önceki tarama yarıda kaldı. Baştan başlamak yerine oradan devam edebilirsin.",
      partialTitle: "Tarama yarıda kaldı",
      partialBody: "Takip ettiğin hesaplardan {loaded} tanesi kontrol edildi. Aşağıdakiler kesin olarak seni takip etmiyor; kalanlar için taramaya devam et. İlerlemen kaydedildi.",
      incompleteList: "Instagram eksik liste döndürdü ({loaded} / {total}). Geri takip etmeyenler henüz doğrulanamadı. İlerlemen kaydedildi; devam etmeden önce bekle.",
      limitedList: "Instagram bu listeyi kısıtlıyor. Geri takip etmeyenler henüz doğrulanamadı. Tekrar denemeden önce bekle.",
      scanNotice: "Büyük hesaplarda tarama 20 dakika veya daha uzun sürebilir. Instagram yine de taramayı kesebilir. Böyle olursa devam etmeden önce bekle; hemen tekrarlamak kısıtlamayı uzatabilir.",
      close: "Kapat",
      langSwitch: "İngilizce'ye geç",
      minimize: "Küçült",
      expand: "Aç",
      langCode: "EN",
      pillScanning: "Taranıyor {current}/{total}",
      pillUnfollowing: "Bırakılıyor {current}/{total}",
      pillResults: "{count} takip etmeyen",
      pillIdle: "Aç"
    }
  };

  const SVG = {
    minimize: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="7.25" width="10" height="1.5" rx="0.75" fill="currentColor"/></svg>',
    close: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm6.7 2.5a6.7 6.7 0 0 0-.1-1.1l1.4-1.1-1.5-2.6-1.7.7a6.6 6.6 0 0 0-1.9-1.1L10.5 1h-3l-.4 1.8a6.6 6.6 0 0 0-1.9 1.1l-1.7-.7L1.9 5.8 3.3 6.9a6.7 6.7 0 0 0 0 2.2L1.9 10.2l1.5 2.6 1.7-.7a6.6 6.6 0 0 0 1.9 1.1L7.5 15h3l.4-1.8a6.6 6.6 0 0 0 1.9-1.1l1.7.7 1.5-2.6-1.4-1.1c.1-.4.1-.7.1-1.1z"/></svg>',
    open: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 3h7v7M13 3L6.5 9.5M9 13H3V7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true"><path fill="currentColor" d="M12 2l1.8 5.4L19 9l-5.2 1.6L12 16l-1.8-5.4L5 9l5.2-1.6L12 2zm6 11l1 2.8L22 17l-3 .8L18 21l-1-3.2L14 17l3-1.2 1-2.8z"/></svg>',
    alert: '<svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true"><path fill="currentColor" d="M12 2 1 21h22L12 2zm0 6 7.5 13h-15L12 8zm-1 4v4h2v-4h-2zm0 5v2h2v-2h-2z"/></svg>',
    check: '<svg viewBox="0 0 16 16" width="36" height="36" aria-hidden="true"><path fill="currentColor" d="M14 4.5L6 12.5l-4-4L3 7.5l3 3 7-7z"/></svg>'
  };

  const persisted = loadStored();

  const state = {
    mode: "idle",
    scanPaused: false,
    scanCancelled: false,
    unfollowPaused: false,
    unfollowBlocked: 0,
    unfollowStartedAt: 0,
    unfollowEndedAt: 0,
    unfollowRequestMs: 0,
    progress: { current: 0, total: 0, label: "scanning", note: "" },
    waitUntil: 0,
    waitReason: "",
    users: [],
    followingCount: 0,
    followersCount: 0,
    selected: new Set(),
    hidden: new Set(persisted.hidden || []),
    log: [],
    search: "",
    filters: persisted.filters || { verified: true, private: true, noAvatar: true, showHidden: false },
    timings: loadTimings(persisted.timings),
    panelPos: persisted.panelPos || null,
    minimized: Boolean(persisted.minimized),
    language: persisted.language === "en" ? "en" : "tr",
    error: "",
    checkpoint: loadCheckpoint(),
    partial: false,
    listMode: false,
    coverage: "",
    unverified: false,
    errorDetail: ""
  };

  let countdownTimer = null;
  let toastTimer = null;
  let cooldownTimer = null;
  let dialogCounter = 0;
  let closeActiveDialog = null;
  let wakeSleep = null;
  let destroyed = false;
  let activeRequest = null;
  let webTokens = null;
  let wwwClaim = "0";
  let webSessionId = "";

  function loadTimings(saved = {}) {
    const timings = { ...DEFAULT_TIMINGS };
    for (const key of Object.keys(timings)) {
      if (Number.isFinite(saved?.[key]) && saved[key] >= 0) timings[key] = saved[key];
    }
    /* Migrate only complete presets. A user who changed even one scan value
       keeps the whole custom set rather than having matching fields rewritten. */
    const scanKeys = ["scanDelayMin", "scanDelayMax", "scanPauseEveryPages", "scanPauseMs"];
    const oldPresets = [
      [700, 1500, 5, 8000],
      [1500, 3000, 5, 20000],
      [1500, 3300, 7, 10000]
    ];
    if (oldPresets.some((preset) => scanKeys.every((key, index) => saved?.[key] === preset[index]))) {
      for (const key of scanKeys) timings[key] = DEFAULT_TIMINGS[key];
    }
    const oldUnfollowPreset = [5000, 9000, 5, 300000];
    const unfollowKeys = ["unfollowDelayMin", "unfollowDelayMax", "unfollowPauseEvery", "unfollowPauseMs"];
    if (unfollowKeys.every((key, index) => saved?.[key] === oldUnfollowPreset[index])) {
      for (const key of unfollowKeys) timings[key] = DEFAULT_TIMINGS[key];
    }
    /* 50 was the default until 2.5.0 and is saved with every panel's state;
       200 loads the following list in a quarter of the requests. */
    if (saved?.usersPerRequest === 50) timings.usersPerRequest = DEFAULT_TIMINGS.usersPerRequest;
    timings.usersPerRequest = Math.min(200, Math.max(1, Math.round(timings.usersPerRequest)));
    return timings;
  }

  function loadStored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  /* A scan on a large account is a few hundred requests, and Instagram can end
     it at any point: a 401 that signs the user out, a 429, a checkpoint. The
     checkpoint keeps what was already fetched, so pasting the script again
     after signing back in continues from the last page instead of starting
     over and running into the same wall. Followers are stored as ids and
     usernames only. */
  function createCheckpoint(viewerId) {
    return {
      viewerId: String(viewerId),
      savedAt: Date.now(),
      following: [],
      followingCursor: "",
      followingDone: false,
      followerIds: [],
      followerUsernames: [],
      followersCursor: "",
      followersDone: false,
      followersGap: false,
      followersTotal: null,
      followingTotal: null,
      /* Ask about each followed account instead of downloading the followers
         (see checkEachIsCheaper). verified holds the answers: true keeps the
         account, false is a confirmed non-follower. */
      checkEach: false,
      checkUnavailable: false,
      verified: {},
      retryAfter: 0,
      /* When the last sign-out happened, and whether the wait ends in a resume. */
      signedOutAt: 0,
      autoResume: false,
      stopReason: "",
      stopDetail: ""
    };
  }

  function loadCheckpoint() {
    try {
      const raw = localStorage.getItem(CHECKPOINT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.viewerId) return null;
      if (!Array.isArray(parsed.following) || !Array.isArray(parsed.followerIds)) return null;
      if (Date.now() - Number(parsed.savedAt || 0) > CHECKPOINT_TTL) return null;
      if (parsed.followingDone && parsed.followersDone) return null;
      /* Stopping before the first page saves no rows. Keep that checkpoint
         when it says why it stopped, so pasting the script again still offers
         Resume instead of a scan that looks finished at zero followers. */
      if (!parsed.following.length && !parsed.followerIds.length && !String(parsed.stopReason || "").trim()) return null;
      return { ...createCheckpoint(parsed.viewerId), ...parsed };
    } catch {
      return null;
    }
  }

  /* A followed account is about 650 characters with its picture link and 130
     without, and the page's storage holds about 5 million: with links a
     checkpoint stopped saving near 7,700 followed accounts, and Resume lost
     everything after that. A resumed list shows no pictures. */
  function storedUser({ profile_pic_url, ...user }) {
    return isDefaultAvatar({ profile_pic_url }) ? { ...user, default_avatar: true } : user;
  }

  function saveCheckpoint(checkpoint) {
    if (!checkpoint) return;
    checkpoint.savedAt = Date.now();
    try {
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify({ ...checkpoint, following: checkpoint.following.map(storedUser) }));
    } catch (error) {
      /* quota or disabled storage: resuming after a re-paste is lost, the run itself is not */
      console.warn("[iu] could not save scan progress:", error);
    }
  }

  function clearCheckpoint() {
    state.checkpoint = null;
    state.partial = false;
    try {
      localStorage.removeItem(CHECKPOINT_KEY);
    } catch {
      /* ignore */
    }
  }

  function saveLastScan(savedAt = Date.now(), users = state.users.filter((u) => u.follows_viewer === false), unverified = state.unverified) {
    const save = (list) => localStorage.setItem(LAST_SCAN_KEY, JSON.stringify({ viewerId: getCookie("ds_user_id"), savedAt, users: list, unverified }));
    try {
      save(users);
    } catch {
      /* Too large with picture links: keep the list without them. */
      try { save(users.map(storedUser)); } catch { /* storage disabled: the next visit simply scans again */ }
    }
  }

  function loadLastScan() {
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_SCAN_KEY) || "null");
      if (!saved || !Array.isArray(saved.users) || !saved.viewerId) return null;
      if (String(saved.viewerId) !== String(getCookie("ds_user_id"))) return null;
      if (Date.now() - Number(saved.savedAt || 0) > CHECKPOINT_TTL) return null;
      return saved;
    } catch {
      return null;
    }
  }

  function showLastScan() {
    const saved = loadLastScan();
    if (!saved) return renderBody();
    state.users = saved.users.map((user) => ({ ...user, follows_viewer: false }));
    state.unverified = Boolean(saved.unverified);
    state.selected.clear();
    state.partial = false;
    state.listMode = false;
    state.coverage = t("lastScanNotice", { age: timeAgo(saved.savedAt) });
    state.mode = "results";
    renderBody();
  }

  function timeAgo(timestamp) {
    const minutes = Math.max(1, Math.round((Date.now() - Number(timestamp)) / 60000));
    const format = new Intl.RelativeTimeFormat(state.language, { numeric: "auto" });
    return minutes < 60 ? format.format(-minutes, "minute") : format.format(-Math.round(minutes / 60), "hour");
  }

  function formatCount(value) {
    const number = Number(value) || 0;
    try {
      return number.toLocaleString(state.language === "tr" ? "tr-TR" : "en-US");
    } catch {
      return String(number);
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        hidden: [...state.hidden],
        timings: state.timings,
        filters: state.filters,
        panelPos: state.panelPos,
        minimized: state.minimized,
        language: state.language
      }));
    } catch {
      /* storage may be disabled; ignore */
    }
  }

  function t(key, vars) {
    const dict = I18N[state.language] || I18N.en;
    const template = dict[key] ?? I18N.en[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "");
  }

  function cleanupExisting() {
    /* DOM events cross Chrome's isolated extension world; window properties
       do not. Stop a console scan when the extension replaces it, and vice versa. */
    document.dispatchEvent(new Event(CLEANUP_EVENT));
    if (typeof window.__iuCleanup === "function") {
      try { window.__iuCleanup(); } catch { /* ignore */ }
    }
    document.getElementById(APP_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
  }

  function injectStyles() {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function mount() {
    const root = document.createElement("div");
    root.id = APP_ID;
    document.body.appendChild(root);
    window.__iuCleanup = unmount;
    document.addEventListener(CLEANUP_EVENT, unmount);
    document.addEventListener("visibilitychange", onVisibilityChange);
    renderShell();
  }

  function unmount() {
    if (destroyed) return;
    destroyed = true;
    state.scanCancelled = true;
    state.unfollowCancelled = true;
    state.scanPaused = false;
    state.unfollowPaused = false;
    activeRequest?.abort();
    wakeUp();
    stopCountdown();
    document.removeEventListener(CLEANUP_EVENT, unmount);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    closeActiveDialog?.();
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    document.getElementById(APP_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    if (window.__iuCleanup === unmount) window.__iuCleanup = null;
  }

  function renderShell() {
    const root = document.getElementById(APP_ID);
    if (!root) return;
    if (state.minimized) {
      root.innerHTML = `
        <button class="iu-pill" data-action="expand" type="button" aria-label="${escapeAttr(t("expand"))}">
          <span class="iu-pill-dot ${pillStateClass()}"></span>
          <span data-pill-label>${escapeHTML(pillLabel())}</span>
        </button>
      `;
      root.querySelector("[data-action='expand']")?.addEventListener("click", () => setMinimized(false));
      applyPanelPosition();
      return;
    }
    root.innerHTML = `
      <section class="iu-panel" role="dialog" aria-label="${escapeAttr(t("title"))}">
        <header class="iu-header" data-drag>
          <div class="iu-brand">
            <span class="iu-brand-dot"></span>
            <div class="iu-brand-text">
              <strong>${escapeHTML(t("title"))}</strong>
              <span data-subtitle>v${VERSION} · ${escapeHTML(t("subtitle"))}</span>
            </div>
          </div>
          <div class="iu-header-actions">
            <button type="button" data-action="settings" aria-label="${escapeAttr(t("settings"))}" title="${escapeAttr(t("settings"))}">${SVG.gear}</button>
            <button type="button" data-action="language" aria-label="${escapeAttr(t("langSwitch"))}" title="${escapeAttr(t("langSwitch"))}"><span data-lang aria-hidden="true">${escapeHTML(t("langCode"))}</span></button>
            <button type="button" data-action="minimize" aria-label="${escapeAttr(t("minimize"))}" title="${escapeAttr(t("minimize"))}">${SVG.minimize}</button>
            <button type="button" data-action="close" aria-label="${escapeAttr(t("close"))}" title="${escapeAttr(t("close"))}">${SVG.close}</button>
          </div>
        </header>
        <div class="iu-body" data-body></div>
      </section>
    `;
    bindHeader(root);
    bindDrag(root.querySelector("[data-drag]"));
    applyPanelPosition();
    renderBody();
  }

  function bindHeader(root) {
    root.querySelector("[data-action='close']")?.addEventListener("click", () => unmount());
    root.querySelector("[data-action='minimize']")?.addEventListener("click", () => setMinimized(true));
    root.querySelector("[data-action='settings']")?.addEventListener("click", showSettings);
    root.querySelector("[data-action='language']")?.addEventListener("click", toggleLanguage);
  }

  function applyPanelPosition() {
    const root = document.getElementById(APP_ID);
    if (!root) return;
    const node = root.querySelector(".iu-panel") || root.querySelector(".iu-pill");
    if (!node) return;
    const pos = state.panelPos;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      const max = panelBounds(node);
      node.style.left = clamp(pos.x, 0, max.x) + "px";
      node.style.top = clamp(pos.y, 0, max.y) + "px";
      node.style.right = "auto";
      node.style.bottom = "auto";
    } else {
      node.style.left = "auto";
      node.style.top = "auto";
      node.style.right = PANEL_MARGIN + "px";
      node.style.bottom = PANEL_MARGIN + "px";
    }
  }

  function panelBounds(node) {
    const rect = node.getBoundingClientRect();
    return {
      x: Math.max(0, window.innerWidth - rect.width),
      y: Math.max(0, window.innerHeight - rect.height)
    };
  }

  function bindDrag(handle) {
    if (!handle) return;
    const panel = handle.closest(".iu-panel");
    if (!panel) return;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;
    let dragging = false;

    handle.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      originX = rect.left;
      originY = rect.top;
      startX = event.clientX;
      startY = event.clientY;
      panel.style.left = originX + "px";
      panel.style.top = originY + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";
      handle.setPointerCapture(event.pointerId);
      handle.classList.add("iu-dragging");
    });

    handle.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const max = panelBounds(panel);
      const x = clamp(originX + (event.clientX - startX), 0, max.x);
      const y = clamp(originY + (event.clientY - startY), 0, max.y);
      panel.style.left = x + "px";
      panel.style.top = y + "px";
    });

    const stop = (event) => {
      if (!dragging) return;
      dragging = false;
      handle.releasePointerCapture?.(event.pointerId);
      handle.classList.remove("iu-dragging");
      const rect = panel.getBoundingClientRect();
      state.panelPos = { x: rect.left, y: rect.top };
      persist();
    };
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  }

  function setMinimized(value) {
    state.minimized = Boolean(value);
    persist();
    renderShell();
  }

  function pillLabel() {
    if (state.mode === "scanning") {
      return t("pillScanning", { current: formatCount(state.progress.current), total: state.progress.total ? formatCount(state.progress.total) : "?" });
    }
    if (state.mode === "unfollowing") {
      return t("pillUnfollowing", { current: state.progress.current, total: state.progress.total });
    }
    if (state.mode === "results" && state.users.length) {
      return t(state.listMode ? "listCount" : "pillResults", { count: state.users.filter((u) => u.follows_viewer === false && !state.hidden.has(u.id)).length });
    }
    return t("pillIdle");
  }

  function pillStateClass() {
    if (state.mode === "scanning" || state.mode === "unfollowing") return "iu-pill-dot--active";
    if (state.error) return "iu-pill-dot--error";
    return "";
  }

  function renderBody() {
    const body = document.querySelector(`#${APP_ID} [data-body]`);
    if (!body) return;
    if (state.mode === "scanning") {
      body.innerHTML = renderScanView();
      bindScan(body);
    } else if (state.mode === "results") {
      /* Hide, filter and select-all redraw the whole results view, which made
         a fresh list at the top. Carry the list's scroll over so the person
         stays where they were instead of scrolling back down after each click. */
      const oldList = body.querySelector("[data-list]");
      const scrollTop = oldList ? oldList.scrollTop : 0;
      body.innerHTML = renderResultsView();
      const newList = body.querySelector("[data-list]");
      if (newList && scrollTop) newList.scrollTop = scrollTop;
      bindResults(body);
    } else if (state.mode === "unfollowing" || state.mode === "unfollowDone") {
      body.innerHTML = renderUnfollowView();
      bindUnfollow(body);
    } else {
      body.innerHTML = renderIdleView();
      bindIdle(body);
    }
    if (state.mode === "scanning" || state.mode === "unfollowing") startCountdown();
    else stopCountdown();
  }

  function renderIdleView() {
    const checkpoint = state.checkpoint;
    const listButton = `<button type="button" class="iu-btn iu-btn--ghost" data-action="paste-list">${escapeHTML(t("listBtn"))}</button>`;
    /* While Instagram holds the account back, a button that answers with the
       same error reads as a broken tool. Starting over would only run into the
       same refusal and throw the progress away, so both wait. */
    const coolingDown = checkpoint?.retryAfter > Date.now();
    const off = coolingDown ? " disabled" : "";
    const autoLine = coolingDown && checkpoint.autoResume ? `<p>${escapeHTML(t("autoResume", { time: clockTime(checkpoint.retryAfter) }))}</p>` : "";
    const resumeActions = checkpoint ? `
        <div class="iu-welcome-actions">
          <button type="button" class="iu-btn iu-btn--primary iu-btn--lg" data-action="resume-scan"${off}>${escapeHTML(coolingDown ? t("resumeScanAt", { time: clockTime(checkpoint.retryAfter) }) : t("resumeScan"))}</button>
          <button type="button" class="iu-btn iu-btn--ghost" data-action="restart-scan"${off}>${escapeHTML(t("startOver"))}</button>
          ${listButton}
        </div>` : "";
    if (state.error) {
      return `
        <div class="iu-welcome">
          <div class="iu-welcome-icon iu-welcome-icon--error">${SVG.alert}</div>
          <h2>${escapeHTML(t("scanFailed"))}</h2>
          <p>${escapeHTML(state.error)}</p>
          ${autoLine}
          ${state.errorDetail ? `<p class="iu-detail">${escapeHTML(t("detailLabel"))}: ${escapeHTML(state.errorDetail)}</p>` : ""}
          ${checkpoint ? resumeActions : `
          <div class="iu-welcome-actions">
            <button type="button" class="iu-btn iu-btn--primary" data-action="scan">${escapeHTML(t("retry"))}</button>
            ${listButton}
          </div>`}
        </div>
      `;
    }
    if (checkpoint) {
      return `
        <div class="iu-welcome">
          <div class="iu-welcome-icon">${SVG.sparkle}</div>
          <h2>${escapeHTML(t("welcomeTitle"))}</h2>
          <p>${escapeHTML(t("resumeHint"))}</p>
          ${checkpoint.stopReason ? `<p>${escapeHTML(checkpoint.stopReason)}</p>` : ""}
          ${autoLine}
          ${checkpoint.stopDetail ? `<p class="iu-detail">${escapeHTML(t("detailLabel"))}: ${escapeHTML(checkpoint.stopDetail)}</p>` : ""}
          ${resumeActions}
        </div>
      `;
    }
    const last = loadLastScan();
    return `
      <div class="iu-welcome">
        <div class="iu-welcome-icon">${SVG.sparkle}</div>
        <h2>${escapeHTML(t("welcomeTitle"))}</h2>
        <p>${escapeHTML(t("welcomeBody"))}</p>
        <p>${escapeHTML(t("scanNotice"))}</p>
        <div class="iu-welcome-actions">
          <button type="button" class="iu-btn iu-btn--primary iu-btn--lg" data-action="scan">${escapeHTML(t("scanBtn"))}</button>
          ${last ? `<button type="button" class="iu-btn iu-btn--ghost" data-action="show-last">${escapeHTML(t("showLastScan", { count: formatCount(last.users.length), age: timeAgo(last.savedAt) }))}</button>` : ""}
          ${listButton}
        </div>
      </div>
    `;
  }

  function bindIdle(body) {
    body.querySelector("[data-action='scan']")?.addEventListener("click", () => startScan());
    body.querySelector("[data-action='show-last']")?.addEventListener("click", showLastScan);
    body.querySelector("[data-action='paste-list']")?.addEventListener("click", showListDialog);
    bindScanResume(body);
  }

  function bindScanResume(body) {
    const mode = state.mode;
    const wait = Number(state.checkpoint?.retryAfter) - Date.now();
    clearTimeout(cooldownTimer);
    if (wait > 0) cooldownTimer = setTimeout(() => {
      if (destroyed || state.mode !== mode) return;
      if (state.checkpoint?.autoResume && !(state.checkpoint.retryAfter > Date.now())) startScan({ resume: true });
      else renderBody();
    }, wait + 1000);
    body.querySelector("[data-action='resume-scan']")?.addEventListener("click", () => startScan({ resume: true }));
    body.querySelector("[data-action='restart-scan']")?.addEventListener("click", () => {
      clearCheckpoint();
      startScan();
    });
  }

  /* The bar is the only place the panel reports how far along a run is, so it
     has to carry the numbers, not just paint them. A scan with no page count
     yet is indeterminate, which means no aria-valuenow at all. */
  function renderBar(percent, valueText, known) {
    const now = known ? ` aria-valuenow="${percent}"` : "";
    return `
      <div class="iu-bar" role="progressbar" aria-labelledby="${PROGRESS_TITLE_ID}"
        aria-valuemin="0" aria-valuemax="100"${now} aria-valuetext="${escapeAttr(valueText)}" data-bar>
        <span data-progress-bar style="width:${percent}%"></span>
      </div>`;
  }

  function renderScanView() {
    const { current, total, label, note } = state.progress;
    const percent = total ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const counter = progressCounter(current, total);
    return `
      <div class="iu-results">
        <div class="iu-progress">
          <div class="iu-progress-head">
            <h2 id="${PROGRESS_TITLE_ID}" data-progress-label>${escapeHTML(state.scanPaused ? t("paused") : t(label))}</h2>
            <p data-progress-note>${escapeHTML(note)}</p>
          </div>
          ${renderBar(percent, counter, Boolean(total))}
          <div class="iu-progress-meta">
            <span data-progress-counter>${escapeHTML(counter)}</span>
            <span data-countdown class="iu-muted"></span>
          </div>
          <div class="iu-progress-actions">
            <button type="button" class="iu-btn" data-action="pause-scan">${escapeHTML(t(state.scanPaused ? "resume" : "pause"))}</button>
            <button type="button" class="iu-btn iu-btn--ghost" data-action="cancel-scan">${escapeHTML(t("cancel"))}</button>
          </div>
        </div>
        ${renderLiveResults()}
      </div>
    `;
  }

  /* With the follower list complete, every followed account missing from it
     is a confirmed non-follower, so they can be listed while the scan runs. */
  function liveUsers() {
    return state.users.filter((u) => u.follows_viewer === false && !state.hidden.has(u.id));
  }

  function renderLiveResults() {
    const checkpoint = state.checkpoint;
    if (!checkpoint?.followersDone && !(checkpoint?.checkEach && checkpoint.followingDone)) {
      return `<div class="iu-results-summary">${escapeHTML(t(checkpoint?.checkEach ? "liveWaitingCheck" : "liveWaiting"))}</div>`;
    }
    const found = liveUsers();
    return `
      <div class="iu-results-summary"><strong data-live-count>${escapeHTML(t("liveFound", { count: formatCount(found.length) }))}</strong> · ${escapeHTML(t(state.checkpoint.followersGap ? "liveHintGap" : "liveHint"))}</div>
      <div class="iu-list" data-live-list>${found.map(renderUserRow).join("")}</div>`;
  }

  function updateLiveResults() {
    const list = document.querySelector(`#${APP_ID} [data-live-list]`);
    if (!list) return;
    const found = liveUsers();
    const shown = list.querySelectorAll("[data-row]").length;
    if (found.length > shown) list.insertAdjacentHTML("beforeend", found.slice(shown).map(renderUserRow).join(""));
    const count = document.querySelector(`#${APP_ID} [data-live-count]`);
    if (count) count.textContent = t("liveFound", { count: formatCount(found.length) });
  }

  function bindScan(body) {
    bindRows(body);
    body.querySelector("[data-action='pause-scan']")?.addEventListener("click", () => {
      state.scanPaused = !state.scanPaused;
      const btn = body.querySelector("[data-action='pause-scan']");
      if (btn) btn.textContent = t(state.scanPaused ? "resume" : "pause");
      const label = body.querySelector("[data-progress-label]");
      if (label) label.textContent = state.scanPaused ? t("paused") : t(state.progress.label);
      wakeUp();
    });
    body.querySelector("[data-action='cancel-scan']")?.addEventListener("click", () => {
      state.scanCancelled = true;
      state.scanPaused = false;
      activeRequest?.abort();
      wakeUp();
    });
  }

  function renderPartialNotice() {
    const checkpoint = state.checkpoint;
    if (!state.partial || !checkpoint) return "";
    /* Same wait as the idle view: Resume here would leave the results for the error screen. */
    const coolingDown = checkpoint.retryAfter > Date.now();
    const off = coolingDown ? " disabled" : "";
    return `
      <div class="iu-notice" role="status">
        <strong>${escapeHTML(t("partialTitle"))}</strong>
        <p>${escapeHTML(t("partialBody", { loaded: formatCount(checkedCount(checkpoint)) }))}</p>
        ${checkpoint.stopReason ? `<p class="iu-notice-reason">${escapeHTML(checkpoint.stopReason)}</p>` : ""}
        ${coolingDown && checkpoint.autoResume ? `<p>${escapeHTML(t("autoResume", { time: clockTime(checkpoint.retryAfter) }))}</p>` : ""}
        ${checkpoint.stopDetail ? `<p class="iu-detail">${escapeHTML(t("detailLabel"))}: ${escapeHTML(checkpoint.stopDetail)}</p>` : ""}
        <div class="iu-notice-actions">
          <button type="button" class="iu-btn iu-btn--primary iu-btn--small" data-action="resume-scan"${off}>${escapeHTML(coolingDown ? t("resumeScanAt", { time: clockTime(checkpoint.retryAfter) }) : t("resumeScan"))}</button>
          <button type="button" class="iu-btn iu-btn--ghost iu-btn--small" data-action="restart-scan"${off}>${escapeHTML(t("startOver"))}</button>
        </div>
      </div>
    `;
  }

  function renderResultsView() {
    const display = getDisplayUsers();
    const totalNonFollowers = state.users.filter((u) => u.follows_viewer === false && !state.hidden.has(u.id)).length;
    const allSelected = display.length > 0 && display.every((u) => state.selected.has(u.id));
    let summary;
    if (state.listMode) summary = t("listCount", { count: totalNonFollowers });
    else if (totalNonFollowers === 0) summary = t("foundNone");
    else if (totalNonFollowers === 1) summary = t("foundOne");
    else summary = t("foundCount", { count: totalNonFollowers });

    return `
      <div class="iu-results">
        ${renderPartialNotice()}
        ${state.unverified ? `<div class="iu-notice" role="status"><p>${escapeHTML(t("gapNotice"))}</p></div>` : ""}
        ${state.listMode ? `<div class="iu-notice" role="status"><p>${escapeHTML(t("listNotice"))}</p>
          <div class="iu-notice-actions"><button type="button" class="iu-btn iu-btn--small" data-action="scan">${escapeHTML(t("scanBtn"))}</button></div></div>` : ""}
        ${state.coverage ? `<div class="iu-notice" role="status"><p>${escapeHTML(state.coverage)}</p>
          <div class="iu-notice-actions"><button type="button" class="iu-btn iu-btn--small" data-action="scan">${escapeHTML(t("rescan"))}</button></div></div>` : ""}
        <div class="iu-results-summary">${escapeHTML(summary)}</div>
        <div class="iu-search-row">
          <input
            class="iu-search"
            type="search"
            data-search
            placeholder="${escapeAttr(t("search"))}"
            value="${escapeAttr(state.search)}"
            autocomplete="off"
            spellcheck="false"
          >
        </div>
        <div class="iu-filters">
          ${filterChip("verified", t("filterVerified"))}
          ${filterChip("private", t("filterPrivate"))}
          ${filterChip("noAvatar", t("filterNoAvatar"))}
          ${filterChip("showHidden", t("filterShowHidden"), state.hidden.size > 0 || state.filters.showHidden)}
        </div>
        <div class="iu-list" data-list>${renderUserList(display)}</div>
        <div class="iu-actionbar">
          <div class="iu-actionbar-left">
            <button type="button" class="iu-btn iu-btn--small" data-action="select-all" ${display.length ? "" : "disabled"}>
              ${escapeHTML(allSelected ? t("selectNone") : t("selectAll"))}
            </button>
            <span class="iu-muted" data-selected-label>${escapeHTML(t("selectedCount", { count: state.selected.size }))}</span>
          </div>
          <div class="iu-actionbar-right">
            <button type="button" class="iu-btn iu-btn--small" data-action="copy" ${display.length ? "" : "disabled"}>${escapeHTML(state.selected.size ? t("copy") : t("copyAll"))}</button>
            <button type="button" class="iu-btn iu-btn--danger iu-btn--small" data-action="unfollow" ${state.selected.size && !state.unverified ? "" : "disabled"}>${escapeHTML(t("unfollow"))}${state.selected.size ? " (" + state.selected.size + ")" : ""}</button>
          </div>
        </div>
      </div>
    `;
  }

  function filterChip(key, label, visible = true) {
    if (!visible && key === "showHidden") return "";
    const active = state.filters[key];
    return `
      <button type="button" class="iu-chip ${active ? "iu-chip--on" : ""}" data-filter="${escapeAttr(key)}" aria-pressed="${active ? "true" : "false"}">
        <span class="iu-chip-tick">${active ? SVG.check : ""}</span>
        ${escapeHTML(label)}
      </button>
    `;
  }

  function renderUserList(display) {
    if (!display.length) {
      return `<div class="iu-list-empty">${escapeHTML(t("noMatches"))}</div>`;
    }
    return display.map(renderUserRow).join("");
  }

  function renderUserRow(user) {
    const hidden = state.hidden.has(user.id);
    const checked = state.selected.has(user.id);
    const tags = [];
    if (user.is_verified) tags.push(`<span class="iu-tag iu-tag--blue">${escapeHTML(t("filterVerified"))}</span>`);
    if (user.is_private) tags.push(`<span class="iu-tag">${escapeHTML(t("filterPrivate"))}</span>`);
    return `
      <div class="iu-row ${hidden ? "iu-row--hidden" : ""} ${checked ? "iu-row--selected" : ""}" data-row="${escapeAttr(user.id)}" role="button" tabindex="0">
        <input type="checkbox" class="iu-row-check" data-select="${escapeAttr(user.id)}" ${checked ? "checked" : ""} aria-label="${escapeAttr(user.username)}">
        <img class="iu-avatar" src="${escapeAttr(user.profile_pic_url || "")}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
        <div class="iu-row-text">
          <div class="iu-row-name">
            <a href="/${encodeURIComponent(user.username)}/" target="_blank" rel="noopener noreferrer" data-stop>@${escapeHTML(user.username)}</a>
            ${tags.join(" ")}
          </div>
          <div class="iu-row-sub">${escapeHTML(user.full_name || "")}</div>
        </div>
        <div class="iu-row-actions">
          <a class="iu-icon-btn" href="/${encodeURIComponent(user.username)}/" target="_blank" rel="noopener noreferrer" data-stop title="${escapeAttr(t("openProfile"))}" aria-label="${escapeAttr(t("openProfile"))}">${SVG.open}</a>
          <button type="button" class="iu-icon-btn iu-text-btn" data-hide="${escapeAttr(user.id)}" data-stop title="${escapeAttr(hidden ? t("unhideTooltip") : t("hideTooltip"))}">${escapeHTML(hidden ? t("unhide") : t("hide"))}</button>
        </div>
      </div>
    `;
  }

  function bindResults(body) {
    const search = body.querySelector("[data-search]");
    if (search) {
      search.addEventListener("input", (event) => {
        state.search = event.target.value;
        const list = body.querySelector("[data-list]");
        if (list) list.innerHTML = renderUserList(getDisplayUsers());
        updateActionBar(body);
      });
    }

    body.querySelectorAll("[data-filter]").forEach((el) => {
      el.addEventListener("click", () => {
        const key = el.getAttribute("data-filter");
        state.filters[key] = !state.filters[key];
        pruneSelectionToDisplayed();
        persist();
        renderBody();
      });
    });

    bindRows(body);

    body.querySelector("[data-action='select-all']")?.addEventListener("click", () => {
      const display = getDisplayUsers();
      const allSelected = display.length && display.every((u) => state.selected.has(u.id));
      if (allSelected) display.forEach((u) => state.selected.delete(u.id));
      else display.forEach((u) => state.selected.add(u.id));
      renderBody();
    });

    body.querySelector("[data-action='copy']")?.addEventListener("click", copyUsernames);
    body.querySelector("[data-action='unfollow']")?.addEventListener("click", confirmUnfollow);
    body.querySelector("[data-action='scan']")?.addEventListener("click", scanFromResults);
    bindScanResume(body);
  }

  /* Scan now under a pasted list or a saved result. Saved progress is not
     thrown away from here: the start screen offers Resume, and its wait. */
  function scanFromResults() {
    if (state.checkpoint) return resetToIdle();
    startScan();
  }

  /* Row clicks are delegated to the body element, which outlives every
     re-render. Binding them on each render stacked the handlers, so after one
     filter change a click toggled a row twice and undid itself. */
  function bindRows(body) {
    if (body.iuRowsBound) return;
    body.iuRowsBound = true;

    body.addEventListener("change", (event) => {
      const checkbox = event.target.closest("[data-select]");
      if (!checkbox) return;
      const id = checkbox.getAttribute("data-select");
      if (checkbox.checked) state.selected.add(id);
      else state.selected.delete(id);
      const row = checkbox.closest("[data-row]");
      if (row) row.classList.toggle("iu-row--selected", checkbox.checked);
      updateActionBar(body);
    });

    body.addEventListener("click", (event) => {
      const hideBtn = event.target.closest("[data-hide]");
      if (hideBtn) {
        event.preventDefault();
        event.stopPropagation();
        const id = hideBtn.getAttribute("data-hide");
        if (state.hidden.has(id)) state.hidden.delete(id);
        else { state.hidden.add(id); state.selected.delete(id); }
        persist();
        renderBody();
        return;
      }
      if (event.target.closest("[data-stop]")) {
        event.stopPropagation();
        return;
      }
      const row = event.target.closest("[data-row]");
      if (!row || event.target.closest(".iu-row-check")) return;
      const id = row.getAttribute("data-row");
      const checkbox = row.querySelector("[data-select]");
      if (!checkbox) return;
      if (state.selected.has(id)) {
        state.selected.delete(id);
        checkbox.checked = false;
      } else {
        state.selected.add(id);
        checkbox.checked = true;
      }
      row.classList.toggle("iu-row--selected", checkbox.checked);
      updateActionBar(body);
    });

    body.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      const row = event.target.closest("[data-row]");
      if (!row || event.target.tagName === "INPUT" || event.target.tagName === "A" || event.target.tagName === "BUTTON") return;
      event.preventDefault();
      row.click();
    });
  }

  function updateActionBar(body) {
    const root = body || document.querySelector(`#${APP_ID} [data-body]`);
    if (!root) return;
    const display = getDisplayUsers();
    const allSelected = display.length > 0 && display.every((u) => state.selected.has(u.id));
    const selectAllBtn = root.querySelector("[data-action='select-all']");
    if (selectAllBtn) {
      selectAllBtn.disabled = display.length === 0;
      selectAllBtn.textContent = allSelected ? t("selectNone") : t("selectAll");
    }
    const copyBtn = root.querySelector("[data-action='copy']");
    if (copyBtn) copyBtn.disabled = display.length === 0;
    updateSelectedLabel(root);
  }

  function updateSelectedLabel(body) {
    const root = body || document.querySelector(`#${APP_ID} [data-body]`);
    if (!root) return;
    const label = root.querySelector("[data-selected-label]");
    if (label) label.textContent = t("selectedCount", { count: state.selected.size });
    const unfollowBtn = root.querySelector("[data-action='unfollow']");
    if (unfollowBtn) {
      unfollowBtn.disabled = state.selected.size === 0 || state.unverified;
      unfollowBtn.textContent = t("unfollow") + (state.selected.size ? " (" + state.selected.size + ")" : "");
    }
    const copyBtn = root.querySelector("[data-action='copy']");
    if (copyBtn) copyBtn.textContent = state.selected.size ? t("copy") : t("copyAll");
  }

  function renderUnfollowView() {
    const total = state.progress.total;
    const done = state.progress.current;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const last = state.log[state.log.length - 1];
    const summary = unfollowSummary();
    return `
      <div class="iu-progress">
        <div class="iu-progress-head">
          <h2 id="${PROGRESS_TITLE_ID}" data-progress-label>${escapeHTML(unfollowTitle())}</h2>
          <p data-progress-note>${escapeHTML(state.progress.note || "")}</p>
        </div>
        ${renderBar(percent, summary, Boolean(total))}
        <div class="iu-progress-meta">
          <span data-progress-counter>${escapeHTML(summary)}</span>
          <span data-countdown class="iu-muted"></span>
        </div>
        <p class="iu-muted" data-unfollow-time>${escapeHTML(unfollowTimeText())}</p>
        <div class="iu-current" data-current ${last ? "" : "hidden"}>
          <span class="iu-muted">${escapeHTML(t("currently"))}</span>
          <strong data-current-user>${last ? "@" + escapeHTML(last.user.username) : ""}</strong>
          <span class="iu-tag ${last && !last.ok ? "iu-tag--red" : "iu-tag--green"}" data-current-tag title="${escapeAttr(last?.reason || "")}">${last && !last.ok ? "✕" : "✓"}</span>
        </div>
        ${state.unfollowBlocked ? `
          <div class="iu-blocked">${escapeHTML(t("unfollowBlocked", { count: state.unfollowBlocked }))}</div>` : ""}
        <div class="iu-progress-actions">
          ${state.mode === "unfollowing" ? `
            <button type="button" class="iu-btn" data-action="pause-unfollow">${escapeHTML(t(state.unfollowPaused ? "resume" : "pause"))}</button>
            <button type="button" class="iu-btn iu-btn--ghost" data-action="cancel-unfollow">${escapeHTML(t("cancel"))}</button>
          ` : `
            <button type="button" class="iu-btn iu-btn--primary" data-action="back-results">${escapeHTML(t("goBack"))}</button>
          `}
        </div>
      </div>
    `;
  }

  function unfollowTitle() {
    if (state.mode === "unfollowDone") return t("unfollowDoneTitle");
    return state.unfollowPaused ? t("paused") : t("unfollowing");
  }

  /* How long the rest of the run takes, from the timings rather than the pace so
     far: a cooldown every few unfollows makes the pace swing by minutes. The wait
     in progress, then for each user left one request (as long as the average so
     far) and, unless it is the last, the delay between actions and any cooldown
     that falls after it. */
  function estimateUnfollowLeftMs({ done, total, timings, requestMs, waitLeftMs = 0, waitReason = "" }) {
    if (done >= total) return 0;
    const every = timings.unfollowPauseEvery;
    const delay = (timings.unfollowDelayMin + timings.unfollowDelayMax) / 2;
    let ms = Math.max(0, waitLeftMs);
    if (waitReason === "nextActionIn" && every > 0 && done > 0 && done % every === 0) ms += timings.unfollowPauseMs;
    for (let i = done; i < total; i += 1) {
      ms += requestMs;
      if (i < total - 1) {
        ms += delay;
        if (every > 0 && (i + 1) % every === 0) ms += timings.unfollowPauseMs;
      }
    }
    return ms;
  }

  function formatDuration(ms) {
    const seconds = Math.max(0, Math.round(ms / 1000));
    if (seconds < 60) return t("durationSeconds", { seconds });
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return t("durationMinutes", { minutes });
    return t("durationHours", { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, "0") });
  }

  /* "3 min elapsed · about 41 min left · about 44 min in all", or "Took 44 min". */
  function unfollowTimeText(now = Date.now()) {
    if (!state.unfollowStartedAt) return "";
    const end = state.mode === "unfollowDone" ? state.unfollowEndedAt || now : now;
    const elapsed = end - state.unfollowStartedAt;
    if (state.mode === "unfollowDone") return t("unfollowTimeDone", { elapsed: formatDuration(elapsed) });
    const done = state.progress.current;
    const left = estimateUnfollowLeftMs({
      done,
      total: state.progress.total,
      timings: state.timings,
      requestMs: done ? state.unfollowRequestMs / done : 1500,
      waitLeftMs: state.waitUntil ? state.waitUntil - now : 0,
      waitReason: state.waitReason
    });
    return t("unfollowTime", {
      elapsed: formatDuration(elapsed),
      left: formatDuration(left),
      total: formatDuration(elapsed + left)
    });
  }

  function updateUnfollowTimeDOM() {
    const node = document.querySelector(`#${APP_ID} [data-unfollow-time]`);
    if (node) node.textContent = unfollowTimeText();
  }

  function unfollowSummary() {
    if (state.mode === "unfollowDone") {
      return t("unfollowDoneBody", {
        ok: state.log.filter((e) => e.ok).length,
        fail: state.log.filter((e) => !e.ok).length
      });
    }
    return t("ofTotal", { current: state.progress.current, total: state.progress.total });
  }

  function bindUnfollow(body) {
    body.querySelector("[data-action='pause-unfollow']")?.addEventListener("click", () => {
      state.unfollowPaused = !state.unfollowPaused;
      const btn = body.querySelector("[data-action='pause-unfollow']");
      if (btn) btn.textContent = t(state.unfollowPaused ? "resume" : "pause");
      const label = body.querySelector("[data-progress-label]");
      if (label) label.textContent = unfollowTitle();
      wakeUp();
    });
    body.querySelector("[data-action='cancel-unfollow']")?.addEventListener("click", () => {
      state.unfollowCancelled = true;
      state.unfollowPaused = false;
      wakeUp();
    });
    body.querySelector("[data-action='back-results']")?.addEventListener("click", () => {
      state.mode = "results";
      state.log = [];
      state.unfollowCancelled = false;
      renderBody();
    });
  }

  async function startScan(options = {}) {
    if (destroyed || state.mode === "scanning" || state.mode === "unfollowing") return;
    if (options.resume && state.checkpoint?.retryAfter > Date.now()) {
      state.error = t("resumeAfter", { time: clockTime(state.checkpoint.retryAfter) });
      state.mode = "idle";
      return renderBody();
    }
    state.error = "";
    state.errorDetail = "";
    state.unverified = false;
    state.mode = "scanning";
    state.scanPaused = false;
    state.scanCancelled = false;
    state.unfollowCancelled = false;
    state.partial = false;
    state.listMode = false;
    state.coverage = "";
    state.users = [];
    state.followingCount = 0;
    state.followersCount = 0;
    state.selected.clear();
    state.log = [];
    state.progress = { current: 0, total: 0, label: "loadingFollowers", note: visibilityNote() };

    let checkpoint = null;
    try {
      const viewerId = getCookie("ds_user_id");
      if (!viewerId) throw new Error(t("cookieMissing"));

      const previous = options.resume ? state.checkpoint : null;
      checkpoint = previous && previous.viewerId === String(viewerId) ? previous : createCheckpoint(viewerId);
      checkpoint.stopReason = "";
      checkpoint.stopDetail = "";
      checkpoint.retryAfter = 0;
      state.checkpoint = checkpoint;
      renderBody();

      /* On a large account the two ways to find non-followers differ by
         hundreds of requests, and Instagram cuts a scan off after a few
         hundred. The profile says how long each list is, so the cheaper way
         is taken; a resumed download is weighed again on what is left. */
      if (!checkpoint.followersDone && !checkpoint.checkEach) {
        Object.assign(checkpoint, await fetchProfileCounts(viewerId));
        if (state.scanCancelled || destroyed) return stopScan(checkpoint);
        checkpoint.checkEach = checkEachIsCheaper(checkpoint);
        saveCheckpoint(checkpoint);
      }

      if (checkpoint.checkEach) {
        if (!checkpoint.followingDone) {
          await scanList(checkpoint, viewerId, "following");
          if (state.scanCancelled || destroyed) return stopScan(checkpoint);
          checkpoint.followingCursor = "";
          checkpoint.followingDone = true;
          saveCheckpoint(checkpoint);
          renderBody();
        }
        const answered = await checkEachFollowed(checkpoint);
        if (state.scanCancelled || destroyed) return stopScan(checkpoint);
        if (answered) {
          /* Accounts Instagram could not settle twice stay unknown: the
             result stays partial, and Resume asks about them again. */
          if (followBackStatus(checkpoint).some((user) => user.follows_viewer === null)) return showResults(checkpoint, false);
          clearCheckpoint();
          showResults(checkpoint, true);
          return;
        }
        /* Instagram did not answer the per-account question; download the followers after all. */
        checkpoint.checkEach = false;
        checkpoint.checkUnavailable = true;
        saveCheckpoint(checkpoint);
        renderBody();
      }

      /* Followers first, as upstream does: once that list is complete, every
         followed account missing from it is a confirmed non-follower, so
         results can stream in and survive a scan that stops halfway. */
      if (!checkpoint.followersDone) {
        await scanList(checkpoint, viewerId, "followers");
        if (state.scanCancelled || destroyed) return stopScan(checkpoint);
        checkpoint.followersCursor = "";
        checkpoint.followersDone = true;
        saveCheckpoint(checkpoint);
      }

      if (state.scanCancelled || destroyed) return stopScan(checkpoint);

      if (!checkpoint.followingDone) {
        state.users = followBackStatus(checkpoint);
        renderBody();
        await scanList(checkpoint, viewerId, "following");
        if (state.scanCancelled || destroyed) return stopScan(checkpoint);
        checkpoint.followingCursor = "";
        checkpoint.followingDone = true;
      }

      /* Cleared first: the saved result needs the storage the progress held. */
      clearCheckpoint();
      showResults(checkpoint, true);
    } catch (error) {
      if (destroyed) return;
      if (state.scanCancelled) return stopScan(checkpoint);
      console.error("[iu] scan failed:", error);
      /* Signing in again is pause enough after a real sign-out. A second one
         within the hour is Instagram holding the account back, so it waits. */
      const signedOutAgain = error?.kind === "session" && checkpoint?.signedOutAt > Date.now() - COOLDOWN_MS.rate;
      const wait = signedOutAgain ? COOLDOWN_MS.html : COOLDOWN_MS[error?.kind];
      const retryAfter = checkpoint && wait ? Date.now() + wait : 0;
      const message = (signedOutAgain ? t("signedOutAgain") : error?.message || String(error) || t("scanFailed")) +
        (retryAfter ? " " + t("resumeAfter", { time: clockTime(retryAfter) }) : "");
      const htmlReply = String(error?.detail || "").startsWith("HTML");
      const detail = scanErrorDetail(error, checkpoint);
      state.errorDetail = detail;
      if (checkpoint) {
        checkpoint.stopReason = message;
        checkpoint.stopDetail = detail;
        checkpoint.retryAfter = retryAfter;
        if (error?.kind === "session") checkpoint.signedOutAt = Date.now();
        /* A rate limit only asks for time, so an open panel resumes by itself
           when the wait is over. Blocks and HTML pages wait for the user. */
        checkpoint.autoResume = error?.kind === "rate";
        saveCheckpoint(checkpoint);
      }
      /* Rows already checked can be shown. An HTML page is not a list, so a
         follower count of 0 from that page stays an error and never a result. */
      if (hasResults(checkpoint)) {
        showResults(checkpoint, false);
        return;
      }
      state.error = message;
      state.mode = "idle";
      if (htmlReply) {
        state.users = [];
        state.followersCount = 0;
        state.followingCount = 0;
      }
      renderBody();
    }
  }

  function clockTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString(state.language === "tr" ? "tr-TR" : "en-US", { hour: "2-digit", minute: "2-digit" });
  }

  /* One line a user can screenshot: which list stopped, how far it got and
     what Instagram sent. */
  function scanErrorDetail(error, checkpoint) {
    let list = "";
    if (checkpoint) {
      const checking = checkpoint.checkEach && checkpoint.followingDone;
      const onFollowers = !checkpoint.checkEach && !checkpoint.followersDone;
      const count = checking ? checkedCount(checkpoint) : onFollowers ? checkpoint.followerIds.length : checkpoint.following.length;
      const name = checking ? "checked" : onFollowers ? "followers" : "following";
      /* "followers 0" is how far the scan got, but on an HTML reply it reads
         as a result. Leave the count off until at least one account was saved. */
      if (!(String(error?.detail || "").startsWith("HTML") && count === 0)) {
        list = checking ? `${name} ${count}/${checkpoint.following.length}` : `${name} ${count}`;
      }
    }
    return [VERSION, list, error?.status ? `HTTP ${error.status}` : "", error?.detail || ""].filter(Boolean).join(" · ");
  }

  /* Cancelling after the follower list is done keeps what was found so far;
     the checkpoint still offers to resume the rest. */
  function stopScan(checkpoint) {
    if (destroyed) return;
    state.scanCancelled = false;
    if (hasResults(checkpoint)) return showResults(checkpoint, false);
    resetToIdle();
  }

  /* Confirmed answers exist once the follower list is complete, or for each
     followed account Instagram was asked about. */
  function hasResults(checkpoint) {
    if (!checkpoint?.following.length) return false;
    return checkpoint.followersDone || (checkpoint.checkEach && Object.keys(checkpoint.verified || {}).length > 0);
  }

  /* Following, each marked whether it follows back: true from the follower
     list or Instagram's answer, false once confirmed, null while unknown. */
  function followBackStatus(checkpoint) {
    const users = addFollowBackStatus(checkpoint.following, followerEntries(checkpoint));
    if (!checkpoint.checkEach) return users;
    const verified = checkpoint.verified || {};
    return users.map((user) => user.follows_viewer ? user : {
      ...user,
      follows_viewer: typeof verified[user.id] === "boolean" ? verified[user.id] : null
    });
  }

  function checkedCount(checkpoint) {
    if (!checkpoint.checkEach) return checkpoint.following.length;
    return followBackStatus(checkpoint).filter((user) => user.follows_viewer !== null).length;
  }

  function followerEntries(checkpoint) {
    const names = checkpoint.followerUsernames || [];
    return checkpoint.followerIds.map((id, index) => ({ id, username: names[index] || "" }));
  }

  function showResults(checkpoint, complete) {
    state.followingCount = checkpoint.following.length;
    state.followersCount = checkpoint.followerIds.length;
    state.users = followBackStatus(checkpoint);
    state.coverage = "";
    state.listMode = false;
    state.partial = !complete;
    /* A gap only hides followers; with checkEach Instagram answered for the rest. */
    state.unverified = Boolean(checkpoint.followersGap) && !checkpoint.checkEach;
    state.mode = "results";
    if (complete) {
      saveLastScan();
      const nonFollowers = state.users.filter((u) => u.follows_viewer === false && !state.hidden.has(u.id)).length;
      toast(t("scanCompletedToast", { count: nonFollowers }));
    }
    renderBody();
  }

  function resetToIdle() {
    if (destroyed) return;
    state.mode = "idle";
    state.listMode = false;
    state.users = [];
    state.scanCancelled = false;
    state.error = "";
    renderBody();
  }

  /* One list, resumed from the checkpoint when it holds a cursor for it. A
     cursor from a previous session can be rejected with a 400 after signing in
     again; that list then restarts from its first page, the other list keeps
     whatever it already has. */
  async function scanList(checkpoint, viewerId, kind) {
    const isFollowing = kind === "following";
    const cursorKey = isFollowing ? "followingCursor" : "followersCursor";
    const label = isFollowing ? (checkpoint.checkEach ? "loadingFollowingFirst" : "loadingFollowing") : "loadingFollowers";
    const total = (isFollowing ? checkpoint.followingTotal : checkpoint.followersTotal) || 0;
    const seed = isFollowing ? checkpoint.following : followerEntries(checkpoint);
    /* A gap in following can only miss non-followers; one in followers could
       list a follower as a non-follower, so those results lose unfollow. */
    const onGap = isFollowing ? () => {} : () => { checkpoint.followersGap = true; };

    const onPage = (results, nextCursor) => {
      if (isFollowing) {
        checkpoint.following = results;
        state.users = followBackStatus(checkpoint);
      } else {
        checkpoint.followerIds = results.map((user) => user.id);
        checkpoint.followerUsernames = results.map((user) => user.username || "");
      }
      checkpoint[cursorKey] = nextCursor;
      saveCheckpoint(checkpoint);
      state.progress = { current: results.length, total, label, note: visibilityNote() };
      updateProgressDOM();
      if (isFollowing) updateLiveResults();
    };

    state.progress = { current: seed.length, total, label, note: visibilityNote() };
    updateProgressDOM();

    try {
      return await fetchFriendshipList(viewerId, kind, onPage, { cursor: checkpoint[cursorKey], seed, onGap });
    } catch (error) {
      if (error?.kind !== "http" || error?.status !== 400 || !checkpoint[cursorKey]) throw error;
      console.warn(`[iu] stored ${kind} cursor was rejected, restarting that list`);
      checkpoint[cursorKey] = "";
      if (isFollowing) checkpoint.following = [];
      else {
        checkpoint.followerIds = [];
        checkpoint.followerUsernames = [];
        checkpoint.followersGap = false;
      }
      return fetchFriendshipList(viewerId, kind, onPage, { onGap });
    }
  }

  async function fetchFriendshipList(viewerId, kind, onPage, options = {}) {
    const results = Array.isArray(options.seed) ? [...options.seed] : [];
    let cursor = options.cursor || "";
    let page = 0;
    const seenCursors = new Set(cursor ? [cursor] : []);
    let emptyRun = 0;

    while (true) {
      if (state.scanPaused) await waitWhile(() => state.scanPaused && !state.scanCancelled);
      if (state.scanCancelled) return dedupe(results);

      const json = await igFetch(friendshipListUrl(viewerId, kind, cursor, state.timings.usersPerRequest));
      if (state.scanCancelled || destroyed) return dedupe(results);
      if (!Array.isArray(json?.users)) {
        throw scanError("format", t("scanFailed"), 200, `no users in reply (${Object.keys(json || {}).join(", ").slice(0, 80)})`);
      }
      if (json.should_limit_list_of_followers === true || json.should_limit_list_of_followings === true) {
        throw scanError("incomplete", t("limitedList"));
      }

      const users = json.users.map(normalizeUser).filter((u) => u.id && u.username);
      results.push(...users);

      const nextCursor = json.next_max_id == null ? "" : String(json.next_max_id);
      /* Instagram can drop the cursor at the end of a list while still saying
         has_more, repeat a cursor, or answer part of a list with empty pages
         that point further, the rest coming after them. Only a caller that
         accounts for a possibly incomplete list (onGap) may go on: a dropped or
         repeated cursor then ends the list, an empty page is stepped over. */
      const noCursor = json.has_more === true && !nextCursor;
      const looped = Boolean(nextCursor) && seenCursors.has(nextCursor);
      const finished = json.has_more === false || !nextCursor || looped;
      const empty = !finished && !users.length;
      if (noCursor || looped || empty) {
        const why = noCursor ? "has_more without next_max_id" : looped ? "repeated next_max_id" : "empty page with has_more";
        if (!options.onGap) throw scanError("format", t("scanFailed"), 200, why);
        if (empty && ++emptyRun > MAX_EMPTY_PAGES) throw scanError("gap", t("emptyPages"), 200, `${MAX_EMPTY_PAGES} empty pages in a row`);
        options.onGap();
      }
      if (!empty) emptyRun = 0;
      onPage(dedupe(results), finished ? "" : nextCursor);
      if (finished) break;

      seenCursors.add(nextCursor);
      cursor = nextCursor;
      page += 1;

      await waitBeforeNextScanPage(page);
    }
    return dedupe(results);
  }

  /* The list endpoints do not say how long they are; the profile page does,
     in one plain page load. Without it the scan goes on without the totals.
     /api/v1/users/<id>/info/ is not asked: it answered 429 in a live test in
     October 2026, and a 429 just before a scan only invites the next one. The
     page abbreviates large counts ("29.6K Followers"), which is close enough
     to pick the cheaper scan. */
  async function fetchProfileCounts(viewerId) {
    const none = { followersTotal: null, followingTotal: null };
    const username = viewerUsername(viewerId);
    if (!username) return none;
    try {
      const response = await fetch(`/${encodeURIComponent(username)}/?hl=en`, { credentials: "include" });
      return (response.ok && parseProfileSummary(await response.text())) || none;
    } catch {
      return none;
    }
  }

  /* Every page carries the signed-in account in its PolarisViewer config. */
  function viewerUsername(viewerId) {
    for (const script of document.querySelectorAll('script[type="application/json"]')) {
      const text = script.textContent || "";
      const at = text.indexOf('"PolarisViewer"');
      if (at === -1) continue;
      const viewer = /"id":"(\d+)"[^]*?"username":"([A-Za-z0-9._]{1,30})"/.exec(text.slice(at, at + 5000));
      if (viewer && viewer[1] === String(viewerId)) return viewer[2];
    }
    return null;
  }

  function parseProfileSummary(html) {
    const match = /([\d.,]+)([KMB]?) Followers, ([\d.,]+)([KMB]?) Following/.exec(html);
    if (!match) return null;
    const scale = { "": 1, K: 1e3, M: 1e6, B: 1e9 };
    const number = (digits, suffix) => Math.round(Number(digits.replace(/,/g, "")) * scale[suffix]);
    const followersTotal = number(match[1], match[2]);
    const followingTotal = number(match[3], match[4]);
    return Number.isFinite(followersTotal) && Number.isFinite(followingTotal) ? { followersTotal, followingTotal } : null;
  }

  /* The rest of the follower list costs a request per FOLLOWER_PAGE_SIZE
     followers; asking about each followed account costs one per account. An
     account with 30,000 followers that follows 800 asks 800 questions
     instead of loading 1,200 pages. */
  function checkEachIsCheaper(checkpoint) {
    const { followersTotal, followingTotal } = checkpoint;
    if (checkpoint.checkUnavailable || !Number.isFinite(followersTotal) || !Number.isFinite(followingTotal)) return false;
    const followerPages = Math.ceil(Math.max(0, followersTotal - checkpoint.followerIds.length) / FOLLOWER_PAGE_SIZE);
    return followingTotal <= followerPages;
  }

  /* One question per followed account Instagram's follower list did not
     already settle. Each answer is final and saved, so what was found
     survives an interrupted scan. Resolves false only when Instagram does not
     answer the question at all, before the first answer. */
  async function checkEachFollowed(checkpoint) {
    const total = checkpoint.following.length;
    let misses = 0;
    let failures = 0;
    let requests = 0;
    /* The second pass asks again about what the first could not settle. */
    for (let pass = 0; pass < 2; pass += 1) {
      const pending = followBackStatus(checkpoint).filter((user) => user.follows_viewer === null);
      let done = total - pending.length;
      state.users = followBackStatus(checkpoint);
      state.progress = { current: done, total, label: "checkingEach", note: visibilityNote() };
      updateProgressDOM();

      for (const user of pending) {
        if (state.scanPaused) await waitWhile(() => state.scanPaused && !state.scanCancelled);
        if (state.scanCancelled || destroyed) return true;
        if (requests > 0) await waitBeforeNextScanPage(requests);
        if (state.scanCancelled || destroyed) return true;
        requests += 1;
        let json = null;
        let status = 0;
        try {
          json = await igFetch(`/api/v1/friendships/show/${encodeURIComponent(user.id)}/`);
        } catch (error) {
          if (error?.kind !== "http") throw error;
          status = error.status;
        }
        if (state.scanCancelled || destroyed) return true;
        const answered = typeof json?.followed_by === "boolean" && typeof json?.following === "boolean";
        const working = Object.keys(checkpoint.verified).length > 0;
        if (answered || (working && status === 404)) {
          /* A 404 once the question works is an account gone since the list
             loaded; keeping it errs toward not unfollowing. One no longer
             followed is no target either. */
          checkpoint.verified[user.id] = answered ? json.followed_by || !json.following : true;
          failures = 0;
          done += 1;
          saveCheckpoint(checkpoint);
          state.users = followBackStatus(checkpoint);
          state.progress = { current: done, total, label: "checkingEach", note: visibilityNote() };
          updateProgressDOM();
          updateLiveResults();
        } else if (!working) {
          /* Before any answer a missing account says nothing about the
             question itself; three unanswered in a row do. */
          if (++misses >= 3) return false;
        } else if (++failures >= 3) {
          /* Any other failure is never taken for an answer: the account stays
             unknown, and three in a row stop the scan so Resume asks again. */
          throw scanError("http", t("scanFailed"), status, "friendships/show failed 3 times in a row");
        }
      }
    }
    return true;
  }

  async function waitBeforeNextScanPage(page) {
    await sleepWithCountdown(randomBetween(SCAN_MICRO_DELAY_MIN, SCAN_MICRO_DELAY_MAX), "scanPause");
    await sleepWithCountdown(randomBetween(state.timings.scanDelayMin, state.timings.scanDelayMax), "scanPause");
    if (state.timings.scanPauseEveryPages > 0 && page % state.timings.scanPauseEveryPages === 0) {
      await sleepWithCountdown(Math.max(
        0,
        state.timings.scanPauseMs + (Math.random() * SCAN_PAUSE_JITTER_MS * 2 - SCAN_PAUSE_JITTER_MS)
      ), "scanPause");
    }
  }

  function friendshipListUrl(viewerId, kind, cursor = "", count = DEFAULT_TIMINGS.usersPerRequest) {
    if (kind !== "following" && kind !== "followers") throw new Error("Unknown friendship list");
    const safeCount = Math.min(200, Math.max(1, Math.round(Number(count) || DEFAULT_TIMINGS.usersPerRequest)));
    const base = `/api/v1/friendships/${encodeURIComponent(viewerId)}/${kind}/?count=${safeCount}&search_surface=follow_list_page`;
    return cursor ? `${base}&max_id=${encodeURIComponent(cursor)}` : base;
  }

  /* Matched by id, with the username as a fallback key as upstream does. A
     fallback can only turn an account into a follower, never the reverse, so
     it errs toward keeping people rather than unfollowing them. */
  function addFollowBackStatus(following, followers) {
    const keys = new Set();
    for (const entry of followers) {
      if (entry && typeof entry === "object") {
        keys.add(String(entry.id));
        if (entry.username) keys.add("@" + String(entry.username).toLowerCase());
      } else {
        keys.add(String(entry));
      }
    }
    return following.map((user) => ({
      ...user,
      follows_viewer: keys.has(String(user.id)) || (Boolean(user.username) && keys.has("@" + String(user.username).toLowerCase()))
    }));
  }

  function scanError(kind, message, status, detail = "") {
    const error = new Error(message);
    error.kind = kind;
    error.status = status;
    error.detail = detail;
    return error;
  }

  /* Path of the final URL after redirects. Staying on /api/ means Instagram
     did not send the browser to login or a challenge; those paths mean it did. */
  function responsePath(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    const withoutOrigin = raw.replace(/^https?:\/\/[^/?#]+/i, "");
    const path = withoutOrigin.split(/[?#]/)[0];
    return path.startsWith("/") ? path : "";
  }

  /* HTTP 200 with an HTML body is not a follower list. The final URL and a
     few markers on the page separate a real sign-out, a challenge, a "please
     wait" limit, and the logged-in site shell Instagram serves when it is
     only limiting the request. That shell is the reported "HTML reply": the
     session is still there, the list is not. A logged-in shell can mention
     the word login inside its scripts, so the API URL plus the logged-in
     class wins over those words. */
  function classifyHtmlReply(response, body) {
    const path = responsePath(response?.url);
    const sample = String(body || "").slice(0, 24000);
    const onApi = path.startsWith("/api/");
    const loggedInShell = /\blogged-in\b/i.test(sample) && !/not-logged-in/i.test(sample);
    const temporaryShell = onApi && loggedInShell;
    const loginPath = /^\/accounts\/login(?:\/|$)/i.test(path);
    const challengePath = /^\/(?:challenge|checkpoint)(?:\/|$)/i.test(path);
    const loginMarkers = /not-logged-in/i.test(sample)
      || /id=["']loginForm["']/i.test(sample)
      || /<title>[^<]{0,40}login[^<]{0,40}instagram/i.test(sample);
    const challengeMarkers = /checkpoint_required|challenge_required/i.test(sample)
      || /help us confirm it.?s you/i.test(sample)
      || /suspicious login/i.test(sample);
    const rateText = /please wait a few minutes|try again later/i.test(sample);

    let label = "HTML page";
    if (loginPath || (loginMarkers && !temporaryShell)) label = "HTML login";
    else if (challengePath || (challengeMarkers && !temporaryShell)) label = "HTML challenge";
    else if (rateText) label = "HTML rate";

    const where = path && path !== "/" ? path.slice(0, 90) : "";
    return [label, where].filter(Boolean).join(" ");
  }

  /* A login page is a real sign-out: signing in again lifts it, so it is
     reported like a 401 and does not wait. */
  function htmlReplyError(response, body) {
    const detail = classifyHtmlReply(response, body);
    if (detail.startsWith("HTML login")) return scanError("session", t("sessionExpired"), response.status, detail);
    return scanError("html", t("htmlInterrupted"), response.status, detail);
  }

  /* Instagram answers list requests that do not look like its own web client's
     with an HTML page (since late October 2026, upstream #372), so every
     request carries the headers that client sends. Its values are read from the
     page's module registry, which keeps them right when Instagram changes them;
     the extension runs in an isolated world and gets the fallbacks. */
  function pageModule(name) {
    try {
      return typeof window.require === "function" ? window.require(name) || null : null;
    } catch {
      return null;
    }
  }

  function asbdId() {
    const id = String(pageModule("BDHeaderConfig")?.ASBD_ID || "");
    return /^\d+$/.test(id) ? id : IG_ASBD_ID;
  }

  /* A token Instagram hands back in x-ig-set-www-claim. The site keeps it in
     sessionStorage under this key and sends "0" until it has one. */
  function getWwwClaim() {
    try {
      return sessionStorage.getItem(WWW_CLAIM_KEY) || wwwClaim;
    } catch {
      return wwwClaim;
    }
  }

  function rememberWwwClaim(response) {
    const claim = response?.headers?.get?.("x-ig-set-www-claim");
    if (!claim) return;
    wwwClaim = claim;
    try {
      sessionStorage.setItem(WWW_CLAIM_KEY, claim);
    } catch { /* storage unavailable, the copy in memory is enough */ }
  }

  /* Three groups of six base-36 characters, the shape of WebSession.getId(). */
  function getWebSessionId() {
    try {
      const id = pageModule("WebSession")?.getId?.();
      if (typeof id === "string" && id) return id;
    } catch { /* not readable, use our own */ }
    if (!webSessionId) {
      const group = () => Math.random().toString(36).slice(2, 8).padEnd(6, "0");
      webSessionId = [group(), group(), group()].join(":");
    }
    return webSessionId;
  }

  function igHeaders() {
    const headers = {
      "x-ig-app-id": IG_APP_ID,
      "x-asbd-id": asbdId(),
      "x-ig-www-claim": getWwwClaim(),
      "x-web-session-id": getWebSessionId(),
      "x-requested-with": "XMLHttpRequest"
    };
    const csrf = getCookie("csrftoken");
    if (csrf) headers["x-csrftoken"] = csrf;
    return headers;
  }

  /* Every way Instagram ends a scan is turned into a message that says what to
     do next, because the checkpoint makes "paste again and resume" the answer
     to all of them. A 401 is a dead session. A 400/403 carrying
     feedback_required or a challenge is a block, even with HTTP 200. An HTTP
     200 whose body is HTML is retried a few times, then the scan pauses on
     the checkpoint. JSON rate limits stop immediately. The raw HTML is not
     scanned for those JSON phrases, or a logged-in shell that mentions login
     would look signed out. */
  async function igFetch(url, init = {}) {
    let attempt = 0;
    let htmlReplies = 0;
    while (true) {
      /* A cancel ends the wait below at once; it must not turn into a request. */
      if (destroyed || state.scanCancelled || state.unfollowCancelled) throw scanError("cancelled", "Cancelled");
      let response;
      const controller = new AbortController();
      activeRequest = controller;
      try {
        response = await fetch(url, {
          ...init,
          credentials: "include",
          headers: { ...igHeaders(), ...(init.headers || {}) },
          signal: controller.signal
        });
        rememberWwwClaim(response);
      } catch (error) {
        if (destroyed || state.scanCancelled) throw scanError("cancelled", "Scan cancelled");
        if (attempt >= MAX_RETRIES) throw scanError("network", t("networkError"), 0);
        await sleepWithCountdown(Math.min(30000, 3000 * Math.pow(2, attempt)), "cooldownIn");
        attempt += 1;
        continue;
      } finally {
        if (activeRequest === controller) activeRequest = null;
      }
      if (destroyed || state.scanCancelled) throw scanError("cancelled", "Scan cancelled");
      const body = await response.text();
      let json;
      try { json = JSON.parse(body); } catch { /* classified below */ }
      const message = json ? String(json.message || json.error_type || "") : "";
      const said = json ? message.slice(0, 120) : "";
      /* Instagram's rate limit often comes as a 401 with require_login and
         "Please wait a few minutes"; signing in again does not lift it, so the
         message is read before the status. */
      if (response.status === 429 || /rate_limit|too many requests|please wait a few minutes/i.test(message)) {
        throw scanError("rate", t("tooManyRequests"), response.status, said);
      }
      if (response.status === 401 || json?.require_login || /login_required/i.test(message)) {
        throw scanError("session", t("sessionExpired"), response.status, said);
      }
      if (response.status === 403 || json?.spam || json?.challenge || json?.checkpoint_url || json?.feedback_required ||
          /feedback_required|checkpoint_required|challenge_required/i.test(message)) {
        throw scanError("blocked", t("scanBlocked"), response.status, said);
      }
      if (response.status >= 500 && response.status < 600) {
        if (attempt >= MAX_RETRIES) {
          throw scanError("http", t("requestFailed", { status: response.status }), response.status);
        }
        const retryAfter = parseRetryAfter(response.headers?.get?.("retry-after"));
        const wait = retryAfter || Math.min(60000, 5000 * Math.pow(2, attempt));
        await sleepWithCountdown(wait, "cooldownIn");
        attempt += 1;
        continue;
      }
      if (response.ok) {
        if (!json || typeof json !== "object") {
          const htmlError = htmlReplyError(response, body);
          const waits = /^HTML (login|challenge)/.test(htmlError.detail) ? HTML_SIGN_IN_WAITS : HTML_REPLY_WAITS;
          if (htmlReplies >= waits.length) throw htmlError;
          await sleepWithCountdown(waits[htmlReplies], "cooldownIn");
          htmlReplies += 1;
          continue;
        }
        if (json.status && json.status !== "ok") throw scanError("http", t("scanFailed"), response.status, message.slice(0, 120));
        return json;
      }
      throw scanError("http", t("requestFailed", { status: response.status }), response.status, json ? message.slice(0, 120) : "");
    }
  }

  function parseRetryAfter(value) {
    if (!value) return 0;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(value);
    if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
    return 0;
  }

  /* Reads the answer to the GraphQL unfollow mutation. ok means Instagram ran
     the mutation; confirmed means its friendship_status already shows the
     follow is gone. A 200 alone proves nothing: Instagram answers unknown
     routes with its HTML page and HTTP 200. */
  function evaluateUnfollowResponse(status, bodyText) {
    const text = typeof bodyText === "string" ? bodyText : "";
    let payload = null;
    try { payload = JSON.parse(text.replace(/^for \(;;\);/, "")); } catch { payload = null; }

    const message = [
      payload?.message,
      payload?.errorSummary,
      payload?.errors ? JSON.stringify(payload.errors) : "",
      payload?.error ? JSON.stringify(payload.error) : ""
    ].filter(Boolean).join(" ");
    const blockedByPayload =
      payload?.feedback_required === true ||
      payload?.spam === true ||
      payload?.require_login === true ||
      /feedback_required|checkpoint_required|challenge_required|login_required|action_blocked|try again later|rate limit/i.test(message);

    if (status === 401 || status === 403 || status === 429 || blockedByPayload) {
      return { ok: false, blocked: true, reason: message || `HTTP ${status}` };
    }
    if (status >= 500) {
      return { ok: false, blocked: false, reason: `HTTP ${status}` };
    }
    if (status < 200 || status >= 300) {
      return { ok: false, blocked: false, reason: message || `HTTP ${status}` };
    }
    if (payload === null) {
      return { ok: false, blocked: false, reason: "unexpected response" };
    }
    if (payload.errors || payload.error || payload.status === "fail" || !payload.data) {
      return { ok: false, blocked: false, reason: message || String(payload.status || "unfollow rejected") };
    }
    const friendship = findFriendshipStatus(payload.data);
    if (friendship && (friendship.following === true || friendship.outgoing_request === true)) {
      return { ok: false, blocked: false, reason: "Instagram still shows you following this account" };
    }
    return { ok: true, blocked: false, reason: "", confirmed: friendship?.following === false };
  }

  function findFriendshipStatus(node) {
    if (!node || typeof node !== "object") return undefined;
    if (node.friendship_status && typeof node.friendship_status === "object") return node.friendship_status;
    for (const value of Object.values(node)) {
      const found = findFriendshipStatus(value);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  function confirmUnfollow() {
    if (destroyed || !state.selected.size || state.unverified) return;
    const count = state.selected.size;
    showDialog({
      title: t("unfollowConfirmTitle", { count }),
      body: t("unfollowConfirmBody"),
      confirmLabel: t("unfollowConfirmBtn", { count }),
      destructive: true,
      onConfirm: () => startUnfollow()
    });
  }

  async function startUnfollow() {
    if (destroyed || state.unverified || state.mode === "scanning" || state.mode === "unfollowing") return;
    const targets = state.users.filter((u) => u.follows_viewer === false && state.selected.has(u.id));
    if (!targets.length) return;
    const csrf = getCookie("csrftoken");
    if (!csrf) {
      toast(t("csrfMissing"));
      return;
    }

    state.mode = "unfollowing";
    state.unfollowPaused = false;
    state.unfollowCancelled = false;
    state.unfollowBlocked = 0;
    state.unfollowStartedAt = Date.now();
    state.unfollowEndedAt = 0;
    state.unfollowRequestMs = 0;
    state.log = [];
    state.progress = { current: 0, total: targets.length, label: "unfollowing", note: "" };
    renderBody();

    let processed = 0;
    for (let i = 0; i < targets.length; i += 1) {
      await waitWhile(() => state.unfollowPaused && !state.unfollowCancelled);
      if (state.unfollowCancelled) break;

      const user = targets[i];
      let outcome = { ok: false, blocked: false, reason: "" };
      const requestStarted = Date.now();
      try {
        outcome = await unfollowUser(user, csrf);
      } catch (error) {
        console.error("[iu] unfollow failed for", user.username, error);
        outcome = { ok: false, blocked: false, reason: error?.message || "" };
      }
      if (destroyed) return;
      state.unfollowRequestMs += Date.now() - requestStarted;
      state.log.push({ user, ok: outcome.ok, reason: outcome.reason });
      if (outcome.ok) {
        state.selected.delete(user.id);
        const userRef = state.users.find((u) => u.id === user.id);
        if (userRef) userRef.unfollowed = true;
      }
      processed += 1;
      state.progress = {
        current: processed,
        total: targets.length,
        label: "unfollowing",
        note: outcome.ok ? "" : outcome.reason
      };
      updateUnfollowDOM();

      if (outcome.blocked) {
        state.unfollowBlocked = targets.length - processed;
        console.warn("[iu] Instagram blocked the unfollow action:", outcome.reason);
        break;
      }

      const isLast = i === targets.length - 1;
      if (!isLast) {
        await sleepWithCountdown(randomBetween(state.timings.unfollowDelayMin, state.timings.unfollowDelayMax), "nextActionIn");
        if (state.timings.unfollowPauseEvery > 0 && (i + 1) % state.timings.unfollowPauseEvery === 0) {
          await sleepWithCountdown(state.timings.unfollowPauseMs, "cooldownIn");
        }
      }
    }

    /* Unfollowed accounts must not come back from a resumed scan or a saved
       result. Matched by username: a pasted list has no ids. */
    const gone = new Set(state.users.filter((u) => u.unfollowed).map((u) => u.username.toLowerCase()));
    const kept = (u) => !gone.has(String(u.username).toLowerCase());
    state.users = state.users.filter((u) => !u.unfollowed);
    if (state.checkpoint) {
      state.checkpoint.following = state.checkpoint.following.filter(kept);
      saveCheckpoint(state.checkpoint);
    }
    const last = loadLastScan();
    if (last) saveLastScan(last.savedAt, last.users.filter(kept), last.unverified);
    state.mode = "unfollowDone";
    state.unfollowEndedAt = Date.now();
    state.waitUntil = 0;
    state.waitReason = "";
    renderBody();
  }

  /* fb_dtsg and lsd are the per-session tokens instagram.com's GraphQL writes
     carry. They come from the page's module registry when the script runs in
     the page, otherwise from the inline page data (the extension runs in an
     isolated world), otherwise from a fresh copy of the page. */
  function webTokensFromHtml(html) {
    const fbDtsg = /"DTSGInitialData",\[\],\{"token":"([^"]+)"/.exec(html)?.[1] || /"dtsg":\{"token":"([^"]+)"/.exec(html)?.[1];
    const lsd = /"LSD",\[\],\{"token":"([^"]+)"/.exec(html)?.[1];
    if (!fbDtsg || !lsd) return null;
    return { fbDtsg, lsd, revision: /"client_revision":(\d+)/.exec(html)?.[1] || "" };
  }

  async function getWebTokens() {
    if (webTokens) return webTokens;
    try {
      const req = window.require;
      if (typeof req === "function") {
        const fbDtsg = req("DTSGInitialData")?.token;
        const lsd = req("LSD")?.token;
        if (fbDtsg && lsd) {
          webTokens = { fbDtsg, lsd, revision: String(req("SiteData")?.client_revision || "") };
          return webTokens;
        }
      }
    } catch { /* module registry not reachable, read the page instead */ }
    webTokens = webTokensFromHtml(document.documentElement?.innerHTML || "");
    if (!webTokens) {
      try {
        const response = await fetch("/", { credentials: "include" });
        webTokens = webTokensFromHtml(await response.text());
      } catch (error) {
        console.warn("[iu] could not load Instagram session tokens:", error);
      }
    }
    return webTokens;
  }

  function jazoest(token) {
    let sum = 0;
    for (let i = 0; i < token.length; i += 1) sum += token.charCodeAt(i);
    return `2${sum}`;
  }

  /* Searches the viewer's own following list for one account. Returns null
     when the lookup itself fails, so an unknown is never counted as success. */
  async function isStillFollowing(user) {
    if (!getCookie("ds_user_id")) return null;
    try {
      const response = await fetch(followingSearchUrl(user.username), { credentials: "include", headers: igHeaders() });
      rememberWwwClaim(response);
      if (!response.ok) return null;
      const json = JSON.parse(await response.text());
      if (!Array.isArray(json?.users)) return null;
      const target = String(user.username).toLowerCase();
      return json.users.some((raw) => {
        const found = normalizeUser(raw);
        return found.id === String(user.id) || found.username.toLowerCase() === target;
      });
    } catch {
      return null;
    }
  }

  function followingSearchUrl(username) {
    return `/api/v1/friendships/${encodeURIComponent(getCookie("ds_user_id") || "")}/following/?count=12&query=${encodeURIComponent(username)}&search_surface=follow_list_page`;
  }

  /* Unfollows the way instagram.com's own Unfollow button does, with the
     usePolarisUnfollowMutation GraphQL query (upstream #363). The old REST
     routes stopped working in October 2026. A result only counts once
     Instagram confirms it: the mutation's friendship_status shows the follow
     is gone, or a search of the following list no longer finds the account. */
  async function unfollowUser(user, csrf) {
    if (destroyed || state.unfollowCancelled) return { ok: false, blocked: true, reason: "Cancelled" };
    /* A pasted username has no id yet. Searching the viewer's own following
       finds it, and finding nothing means there is nothing to unfollow. */
    if (user.listed) {
      let found;
      try {
        found = (await igFetch(followingSearchUrl(user.username))).users;
      } catch (error) {
        return { ok: false, blocked: ["rate", "session", "blocked", "html"].includes(error?.kind), reason: error?.message || t("lookupFailed") };
      }
      if (!Array.isArray(found)) return { ok: false, blocked: false, reason: t("lookupFailed") };
      const match = found.map(normalizeUser).find((u) => u.username.toLowerCase() === user.username);
      if (!match) return { ok: false, blocked: false, reason: t("notFollowing") };
      user = { ...user, id: match.id };
    }
    const tokens = await getWebTokens();
    if (!tokens) return { ok: false, blocked: false, reason: "Instagram session tokens (fb_dtsg, lsd) not found on the page" };

    const params = {
      av: getCookie("ds_user_id") || "",
      __d: "www",
      __user: "0",
      __a: "1",
      __comet_req: "7",
      fb_dtsg: tokens.fbDtsg,
      jazoest: jazoest(tokens.fbDtsg),
      lsd: tokens.lsd,
      fb_api_caller_class: "RelayModern",
      fb_api_req_friendly_name: UNFOLLOW_FRIENDLY_NAME,
      variables: JSON.stringify({
        target_user_id: String(user.id),
        container_module: "profile",
        nav_chain: "PolarisProfilePostsTabRoot:profilePage:1:via_cold_start"
      }),
      server_timestamps: "true",
      doc_id: UNFOLLOW_DOC_ID
    };
    if (tokens.revision) {
      params.__rev = tokens.revision;
      params.__spin_r = tokens.revision;
    }

    const body = new URLSearchParams(params).toString();
    let response;
    try {
      response = await fetch("/api/graphql", {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-csrftoken": csrf,
          "x-fb-friendly-name": UNFOLLOW_FRIENDLY_NAME,
          "x-fb-lsd": tokens.lsd,
          "x-ig-app-id": IG_APP_ID,
          "x-asbd-id": asbdId()
        },
        body
      });
    } catch (error) {
      return { ok: false, blocked: false, reason: error?.message || "network error" };
    }
    const outcome = evaluateUnfollowResponse(response.status, await response.text().catch(() => ""));
    if (!outcome.ok) {
      if (!outcome.blocked) console.warn("[iu] unfollow not accepted for", user.username, outcome.reason);
      return { ok: false, blocked: outcome.blocked, reason: outcome.reason };
    }
    if (outcome.confirmed) return { ok: true, blocked: false, reason: "" };

    const still = await isStillFollowing(user);
    if (still === false) return { ok: true, blocked: false, reason: "" };
    const reason = still ? "Instagram answered but you still follow this account" : "Instagram answered but the unfollow could not be confirmed";
    console.warn("[iu]", user.username, reason);
    return { ok: false, blocked: false, reason };
  }

  async function copyUsernames() {
    const display = getDisplayUsers();
    const target = state.selected.size
      ? display.filter((u) => state.selected.has(u.id))
      : display;
    if (!target.length) return;
    const text = target.map((u) => u.username).sort().join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast(t("copiedToast", { count: target.length }));
    } catch (error) {
      console.error("[iu] copy failed:", error);
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast(t("copiedToast", { count: target.length })); }
      catch { /* give up */ }
      ta.remove();
    }
  }

  /* Usernames from pasted text: the first word of each line, with or without
     @, as a profile link, or several joined by commas without spaces. Only
     the first word, because a list copied off a page by hand carries dates
     and names whose words are valid usernames too ("Mar 5, 2024"). */
  function parseUsernames(text) {
    const names = String(text || "").split(/\r?\n/).flatMap((line) => {
      const word = line.trim().split(/\s+/)[0] || "";
      const link = /instagram\.com\/([^/?#]+)/i.exec(word)?.[1];
      return link ? [link] : word.split(/[,;]/);
    }).map((part) => part.replace(/^@/, "").toLowerCase())
      .filter((name) => /^[a-z0-9._]{1,30}$/.test(name));
    return [...new Set(names)];
  }

  /* The way out when a scan cannot finish: a list from the data file
     (instagram.cobanov.dev/export) or an earlier result, unfollowed with no
     scan at all. */
  function showListDialog() {
    showDialog({
      title: t("listTitle"),
      body: t("listBody"),
      contentHTML: `<textarea class="iu-textarea" data-list-input rows="8" spellcheck="false" autocomplete="off" aria-label="${escapeAttr(t("listTitle"))}"></textarea>`,
      confirmLabel: t("listShow"),
      onConfirm: (dialog) => showPastedList(dialog.querySelector("[data-list-input]")?.value)
    });
  }

  /* Until unfollowUser looks a pasted account up, its username is its key. */
  function showPastedList(text) {
    const names = parseUsernames(text);
    if (!names.length) return toast(t("listEmpty"));
    state.users = names.map((username) => ({
      id: "@" + username, username, full_name: "", profile_pic_url: "",
      is_verified: false, is_private: false, follows_viewer: false, listed: true
    }));
    state.selected.clear();
    state.users.forEach((user) => state.selected.add(user.id));
    state.listMode = true;
    state.unverified = false;
    state.partial = false;
    state.coverage = "";
    state.error = "";
    state.search = "";
    state.mode = "results";
    renderBody();
  }

  function showSettings() {
    const fields = [
      ["scanDelayMin", "minScanDelay", 100, 0],
      ["scanDelayMax", "maxScanDelay", 100, 0],
      ["scanPauseEveryPages", "scanPauseEvery", 1, 0],
      ["scanPauseMs", "scanPauseLength", 1000, 0],
      ["usersPerRequest", "usersPerRequest", 1, 1, 200],
      ["unfollowDelayMin", "minUnfollowDelay", 1000, 0],
      ["unfollowDelayMax", "maxUnfollowDelay", 1000, 0],
      ["unfollowPauseEvery", "unfollowPauseEvery", 1, 0],
      ["unfollowPauseMs", "unfollowPauseLength", 1000, 0]
    ];
    const formHTML = fields.map(([key, label, step, min, max]) => `
      <label class="iu-field">
        <span>${escapeHTML(t(label))}</span>
        <input type="number" min="${min}"${max ? ` max="${max}"` : ""} step="${step}" data-setting="${escapeAttr(key)}" value="${Number(state.timings[key])}">
      </label>
    `).join("");

    showDialog({
      title: t("settingsTitle"),
      body: t("settingsBody"),
      contentHTML: `<div class="iu-form">${formHTML}</div>`,
      confirmLabel: t("save"),
      extraButton: { label: t("restoreDefaults"), action: "restore" },
      onConfirm: (dialog) => {
        dialog.querySelectorAll("[data-setting]").forEach((input) => {
          const key = input.getAttribute("data-setting");
          const val = Number(input.value);
          const min = Number(input.min || 0);
          const max = input.max ? Number(input.max) : Infinity;
          if (Number.isFinite(val) && val >= min && val <= max) state.timings[key] = val;
        });
        persist();
        toast(t("saved"));
      },
      onExtra: (dialog) => {
        Object.assign(state.timings, DEFAULT_TIMINGS);
        dialog.querySelectorAll("[data-setting]").forEach((input) => {
          const key = input.getAttribute("data-setting");
          input.value = state.timings[key];
        });
      }
    });
  }

  function showDialog({ title, body, contentHTML, confirmLabel, destructive, extraButton, onConfirm, onExtra }) {
    dialogCounter += 1;
    const titleId = `${APP_ID}-dialog-title-${dialogCounter}`;
    const previouslyFocused = document.activeElement;
    const overlay = document.createElement("div");
    overlay.className = "iu-overlay";
    overlay.innerHTML = `
      <div class="iu-dialog" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
        <h3 id="${titleId}">${escapeHTML(title)}</h3>
        ${body ? `<p>${escapeHTML(body)}</p>` : ""}
        ${contentHTML || ""}
        <div class="iu-dialog-actions">
          ${extraButton ? `<button type="button" class="iu-btn iu-btn--ghost iu-btn--small" data-extra>${escapeHTML(extraButton.label)}</button>` : ""}
          <button type="button" class="iu-btn iu-btn--small" data-cancel>${escapeHTML(t("cancel"))}</button>
          <button type="button" class="iu-btn iu-btn--small ${destructive ? "iu-btn--danger" : "iu-btn--primary"}" data-confirm>${escapeHTML(confirmLabel)}</button>
        </div>
      </div>
    `;
    document.getElementById(APP_ID).appendChild(overlay);
    const dialog = overlay.querySelector(".iu-dialog");

    const close = () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (closeActiveDialog === close) closeActiveDialog = null;
      overlay.remove();
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };

    /* aria-modal only tells assistive tech the rest of the page is inert; Tab
       still has to be held inside the dialog for that to be true. */
    const focusables = () => Array.from(
      dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.disabled && el.getClientRects().length > 0);

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    closeActiveDialog = close;

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    overlay.querySelector("[data-cancel]").addEventListener("click", close);
    overlay.querySelector("[data-confirm]").addEventListener("click", () => {
      try { onConfirm?.(dialog); } finally { close(); }
    });
    if (extraButton && onExtra) {
      overlay.querySelector("[data-extra]").addEventListener("click", () => onExtra(dialog));
    }

    /* Never open a destructive dialog with the destructive button pre-focused. */
    (dialog.querySelector("input, textarea") || (destructive ? dialog.querySelector("[data-cancel]") : dialog)).focus();
  }

  function toggleLanguage() {
    state.language = state.language === "tr" ? "en" : "tr";
    persist();
    renderShell();
  }

  function getDisplayUsers() {
    const query = state.search.trim().toLowerCase();
    return state.users
      .filter((u) => u.follows_viewer === false)
      .filter((u) => state.filters.showHidden ? state.hidden.has(u.id) : !state.hidden.has(u.id))
      .filter((u) => state.filters.verified || !u.is_verified)
      .filter((u) => state.filters.private || !u.is_private)
      .filter((u) => state.filters.noAvatar || !isDefaultAvatar(u))
      .filter((u) => !query || (u.username + " " + (u.full_name || "")).toLowerCase().includes(query))
      .sort((a, b) => a.username.localeCompare(b.username));
  }

  function pruneSelectionToDisplayed() {
    if (!state.selected.size) return;
    const visible = new Set(getDisplayUsers().map((u) => u.id));
    state.selected.forEach((id) => {
      if (!visible.has(id)) state.selected.delete(id);
    });
  }

  function normalizeUser(raw) {
    return {
      id: String(raw.id || raw.pk || raw.pk_id || ""),
      username: String(raw.username || ""),
      full_name: String(raw.full_name || ""),
      profile_pic_url: String(raw.profile_pic_url || raw.profile_pic_url_hd || ""),
      is_verified: Boolean(raw.is_verified),
      is_private: Boolean(raw.is_private),
      follows_viewer: Boolean(raw.follows_viewer ?? raw.friendship_status?.followed_by ?? raw.followed_by)
    };
  }

  function dedupe(list) {
    const seen = new Set();
    return list.filter((u) => {
      if (!u.id || seen.has(u.id)) return false;
      seen.add(u.id);
      return true;
    });
  }

  function isDefaultAvatar(user) {
    const url = user.profile_pic_url || "";
    return Boolean(user.default_avatar) || /44884218_345707102882519|464760996_1254146839119862/.test(url);
  }

  function getCookie(name) {
    const match = document.cookie.match(new RegExp("(^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)"));
    return match ? decodeURIComponent(match[2]) : null;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
  }

  /* Chrome throttles a background tab to one timer per minute after a few
     minutes hidden. Waiting in 250ms slices turned an 8s pause into half an
     hour there, which read as "the scan is stuck". Every wait is now a single
     timer, and pause/cancel wake it instead of polling. Resolves true when
     the timer ran out and false when something woke it early. */
  function interruptibleSleep(ms) {
    return new Promise((resolve) => {
      let timer = null;
      let settled = false;
      const finish = (expired) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (wakeSleep === finish) wakeSleep = null;
        resolve(expired);
      };
      wakeSleep = finish;
      timer = setTimeout(() => finish(true), Math.max(0, ms));
    });
  }

  function wakeUp() {
    if (typeof wakeSleep === "function") wakeSleep(false);
  }

  function visibilityNote() {
    return typeof document !== "undefined" && document.hidden ? t("keepTabVisible") : "";
  }

  function onVisibilityChange() {
    if (state.mode !== "scanning") return;
    state.progress.note = visibilityNote();
    updateProgressDOM();
  }

  function randomBetween(min, max) {
    const lo = Math.min(min, max);
    const hi = Math.max(min, max);
    return Math.floor(Math.random() * (hi - lo)) + lo;
  }

  async function waitWhile(predicate, interval = 1000) {
    while (predicate()) await interruptibleSleep(interval);
  }

  async function sleepWithCountdown(ms, reasonKey) {
    state.waitReason = reasonKey;
    let remaining = Math.max(0, ms);
    while (remaining > 0) {
      if (state.scanCancelled || state.unfollowCancelled) break;
      if (state.scanPaused || state.unfollowPaused) {
        state.waitUntil = 0;
        updateCountdownDOM();
        await waitWhile(() => (state.scanPaused || state.unfollowPaused) && !state.scanCancelled && !state.unfollowCancelled);
        continue;
      }
      state.waitUntil = Date.now() + remaining;
      updateCountdownDOM();
      const before = Date.now();
      const expired = await interruptibleSleep(remaining);
      remaining = expired ? 0 : Math.max(0, remaining - (Date.now() - before));
    }
    state.waitUntil = 0;
    state.waitReason = "";
    updateCountdownDOM();
  }

  function startCountdown() {
    if (countdownTimer) return;
    countdownTimer = setInterval(updateCountdownDOM, 500);
  }

  function stopCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function updateCountdownDOM() {
    if (state.mode === "unfollowing") updateUnfollowTimeDOM();
    const node = document.querySelector(`#${APP_ID} [data-countdown]`);
    if (!node) return;
    if (!state.waitUntil) {
      node.textContent = "";
      return;
    }
    const remaining = Math.max(0, Math.ceil((state.waitUntil - Date.now()) / 1000));
    const reason = state.waitReason || "nextActionIn";
    node.textContent = t(reason, { seconds: remaining });
  }

  function progressCounter(current, total) {
    if (total) return t("ofTotal", { current: formatCount(current), total: formatCount(total) });
    const key = { loadingFollowers: "countFollowers", loadingFollowing: "countFollowing" }[state.progress.label] || "ofUnknown";
    return t(key, { current: formatCount(current) });
  }

  function setBar(root, percent, valueText, known) {
    const bar = root.querySelector("[data-progress-bar]");
    if (bar) bar.style.width = percent + "%";
    const box = root.querySelector("[data-bar]");
    if (!box) return;
    if (known) box.setAttribute("aria-valuenow", String(percent));
    else box.removeAttribute("aria-valuenow");
    box.setAttribute("aria-valuetext", valueText);
  }

  function updatePillDOM() {
    if (!state.minimized) return;
    const pillLabelEl = document.querySelector(`#${APP_ID} [data-pill-label]`);
    if (pillLabelEl) pillLabelEl.textContent = pillLabel();
  }

  function updateProgressDOM() {
    const root = document.querySelector(`#${APP_ID} [data-body]`);
    if (!root) return;
    const { current, total, label, note } = state.progress;
    const percent = total ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const counter = progressCounter(current, total);
    setBar(root, percent, counter, Boolean(total));
    const counterEl = root.querySelector("[data-progress-counter]");
    if (counterEl) counterEl.textContent = counter;
    const labelEl = root.querySelector("[data-progress-label]");
    if (labelEl) labelEl.textContent = state.scanPaused ? t("paused") : t(label);
    const noteEl = root.querySelector("[data-progress-note]");
    if (noteEl) noteEl.textContent = note || "";
    updatePillDOM();
  }

  /* Rebuilding the whole view after every request moved keyboard focus off the
     Pause button, so the run could not be paused from the keyboard. */
  function updateUnfollowDOM() {
    const root = document.querySelector(`#${APP_ID} [data-body]`);
    if (!root) return;
    const { current, total, note } = state.progress;
    const percent = total ? Math.min(100, Math.round((current / total) * 100)) : 0;
    const summary = unfollowSummary();
    setBar(root, percent, summary, Boolean(total));
    const counterEl = root.querySelector("[data-progress-counter]");
    if (counterEl) counterEl.textContent = summary;
    const labelEl = root.querySelector("[data-progress-label]");
    if (labelEl) labelEl.textContent = unfollowTitle();
    const noteEl = root.querySelector("[data-progress-note]");
    if (noteEl) noteEl.textContent = note || "";
    updateUnfollowTimeDOM();
    const last = state.log[state.log.length - 1];
    const currentEl = root.querySelector("[data-current]");
    if (currentEl) {
      currentEl.hidden = !last;
      if (last) {
        const userEl = currentEl.querySelector("[data-current-user]");
        if (userEl) userEl.textContent = "@" + last.user.username;
        const tagEl = currentEl.querySelector("[data-current-tag]");
        if (tagEl) {
          tagEl.textContent = last.ok ? "✓" : "✕";
          tagEl.title = last.reason || "";
          tagEl.classList.toggle("iu-tag--green", last.ok);
          tagEl.classList.toggle("iu-tag--red", !last.ok);
        }
      }
    }
    updatePillDOM();
  }

  function toast(message) {
    const root = document.getElementById(APP_ID);
    if (!root) return;
    root.querySelector(".iu-toast")?.remove();
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    const node = document.createElement("div");
    node.className = "iu-toast";
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    node.textContent = message;
    root.appendChild(node);
    toastTimer = setTimeout(() => { node.remove(); toastTimer = null; }, 3500);
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function escapeAttr(value) {
    return escapeHTML(value);
  }

  const CSS = `
    #${APP_ID}, #${APP_ID} * { box-sizing: border-box; }
    #${APP_ID} {
      --iu-bg: #161513;
      --iu-bg-2: #201e1a;
      --iu-bg-3: #2b2823;
      --iu-line: rgba(247,244,239,0.10);
      --iu-line-strong: rgba(247,244,239,0.20);
      --iu-text: #f7f4ef;
      --iu-muted: #9a948a;
      --iu-accent: #f0508a;
      --iu-accent-2: #ff6b9d;
      --iu-gradient: linear-gradient(135deg, #feda75, #fa7e1e, #d62976, #962fbf, #4f5bd5);
      --iu-danger: #b3251c;
      --iu-danger-text: #f06a5d;
      --iu-success: #22c55e;
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483647;
      color: var(--iu-text);
      color-scheme: dark;
      font: 14px/1.45 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    }
    #${APP_ID} .iu-list, #${APP_ID} .iu-form {
      scrollbar-width: thin;
      scrollbar-color: var(--iu-line-strong) transparent;
    }
    #${APP_ID} .iu-list::-webkit-scrollbar,
    #${APP_ID} .iu-form::-webkit-scrollbar { width: 8px; }
    #${APP_ID} .iu-list::-webkit-scrollbar-track,
    #${APP_ID} .iu-form::-webkit-scrollbar-track { background: transparent; }
    #${APP_ID} .iu-list::-webkit-scrollbar-thumb,
    #${APP_ID} .iu-form::-webkit-scrollbar-thumb {
      background: var(--iu-line-strong);
      border-radius: 4px;
    }
    #${APP_ID} .iu-list::-webkit-scrollbar-thumb:hover,
    #${APP_ID} .iu-form::-webkit-scrollbar-thumb:hover { background: var(--iu-muted); }
    #${APP_ID} :focus-visible {
      outline: 2px solid var(--iu-accent);
      outline-offset: 2px;
    }
    #${APP_ID} > * { pointer-events: auto; }
    #${APP_ID} button, #${APP_ID} input, #${APP_ID} a { font: inherit; color: inherit; }
    #${APP_ID} a { text-decoration: none; }
    #${APP_ID} button { cursor: pointer; }
    #${APP_ID} [hidden] { display: none !important; }

    #${APP_ID} .iu-panel {
      position: absolute;
      width: ${PANEL_WIDTH}px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 24px);
      display: flex;
      flex-direction: column;
      background: var(--iu-bg);
      border: 1px solid var(--iu-line);
      border-radius: 14px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.3);
      overflow: hidden;
      animation: iu-pop 0.18s ease-out;
    }
    @keyframes iu-pop {
      from { opacity: 0; transform: translateY(8px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    #${APP_ID} .iu-header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 12px 12px 14px;
      border-bottom: 1px solid var(--iu-line);
      cursor: grab;
      user-select: none;
      background: linear-gradient(180deg, rgba(255,255,255,0.02), transparent);
    }
    #${APP_ID} .iu-header.iu-dragging { cursor: grabbing; }
    #${APP_ID} .iu-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
    #${APP_ID} .iu-brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--iu-gradient);
      flex-shrink: 0;
    }
    #${APP_ID} .iu-brand-text { min-width: 0; }
    #${APP_ID} .iu-brand-text strong { display: block; font-size: 14px; font-weight: 600; }
    #${APP_ID} .iu-brand-text span { display: block; font-size: 11px; color: var(--iu-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #${APP_ID} .iu-header-actions { display: flex; gap: 4px; flex-shrink: 0; }
    #${APP_ID} .iu-header-actions button {
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border: none;
      background: transparent;
      border-radius: 6px;
      color: var(--iu-muted);
      transition: background 0.15s, color 0.15s;
      font-size: 11px;
      font-weight: 600;
    }
    #${APP_ID} .iu-header-actions button:hover { background: var(--iu-bg-2); color: var(--iu-text); }
    #${APP_ID} .iu-header-actions svg { display: block; }

    #${APP_ID} .iu-body {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    #${APP_ID} .iu-welcome {
      padding: 28px 22px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    #${APP_ID} .iu-welcome-icon {
      width: 64px;
      height: 64px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: rgba(240,80,138,0.15);
      color: var(--iu-accent);
      margin-bottom: 4px;
    }
    #${APP_ID} .iu-welcome-icon--error { background: rgba(240,106,93,0.15); color: var(--iu-danger-text); }
    #${APP_ID} .iu-welcome h2 { margin: 0; font-size: 17px; font-weight: 600; }
    #${APP_ID} .iu-welcome p { margin: 0; color: var(--iu-muted); font-size: 13px; max-width: 300px; }
    #${APP_ID} .iu-welcome-actions { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 6px; }

    #${APP_ID} .iu-notice {
      margin: 12px 16px 0;
      padding: 12px 14px;
      border: 1px solid rgba(240,180,80,0.45);
      border-radius: 10px;
      background: rgba(240,180,80,0.10);
      font-size: 13px;
    }
    #${APP_ID} .iu-notice strong { display: block; margin-bottom: 4px; font-weight: 600; }
    #${APP_ID} .iu-notice p { margin: 0; color: var(--iu-muted); font-size: 12px; line-height: 1.45; }
    #${APP_ID} .iu-notice-reason { margin-top: 6px !important; color: var(--iu-text) !important; }
    #${APP_ID} .iu-detail { margin-top: 6px !important; font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace !important; color: var(--iu-muted) !important; overflow-wrap: anywhere !important; user-select: all !important; }
    #${APP_ID} .iu-notice-actions { display: flex; gap: 8px; margin-top: 10px; }

    #${APP_ID} .iu-btn {
      border: 1px solid var(--iu-line);
      background: var(--iu-bg-2);
      color: var(--iu-text);
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      transition: background 0.15s, border-color 0.15s, transform 0.05s;
    }
    #${APP_ID} .iu-btn:hover:not(:disabled) { background: var(--iu-bg-3); border-color: var(--iu-line-strong); }
    #${APP_ID} .iu-btn:active:not(:disabled) { transform: scale(0.98); }
    #${APP_ID} .iu-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    #${APP_ID} .iu-btn--primary { background: var(--iu-accent); border-color: var(--iu-accent); color: var(--iu-bg); }
    #${APP_ID} .iu-btn--primary:hover:not(:disabled) { background: var(--iu-accent-2); border-color: var(--iu-accent-2); }
    #${APP_ID} .iu-btn--danger { background: var(--iu-danger); border-color: var(--iu-danger); color: #fff; }
    #${APP_ID} .iu-btn--danger:hover:not(:disabled) { background: #8f1d16; border-color: #8f1d16; }
    #${APP_ID} .iu-btn--ghost { background: transparent; }
    #${APP_ID} .iu-btn--lg { padding: 10px 20px; font-size: 14px; margin-top: 8px; }
    #${APP_ID} .iu-btn--small { padding: 6px 10px; font-size: 12px; }

    #${APP_ID} .iu-progress { padding: 22px 20px; display: flex; flex-direction: column; gap: 14px; }
    #${APP_ID} .iu-progress-head h2 { margin: 0; font-size: 15px; font-weight: 600; }
    #${APP_ID} .iu-progress-head p { margin: 4px 0 0; color: var(--iu-muted); font-size: 12px; min-height: 1em; }
    #${APP_ID} .iu-bar {
      height: 6px;
      border-radius: 3px;
      background: rgba(255,255,255,0.06);
      overflow: hidden;
    }
    #${APP_ID} .iu-bar > span {
      display: block;
      height: 100%;
      background: var(--iu-gradient);
      transition: width 0.3s ease;
    }
    #${APP_ID} .iu-bar:not([aria-valuenow]) > span { width: 30% !important; animation: iu-slide 1.6s ease-in-out infinite; }
    @keyframes iu-slide {
      from { transform: translateX(-100%); }
      to { transform: translateX(340%); }
    }
    #${APP_ID} .iu-progress-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
    }
    #${APP_ID} .iu-progress-actions { display: flex; gap: 8px; }
    #${APP_ID} .iu-current {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px;
      background: var(--iu-bg-2);
      border-radius: 8px;
      font-size: 12px;
    }
    #${APP_ID} .iu-current strong { font-weight: 600; }

    #${APP_ID} .iu-blocked {
      padding: 10px;
      border-radius: 8px;
      font-size: 12px;
      line-height: 1.5;
      color: #fecaca;
      background: rgba(240, 106, 93, 0.12);
      border: 1px solid rgba(240, 106, 93, 0.35);
    }

    #${APP_ID} .iu-results {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    #${APP_ID} .iu-results-summary {
      padding: 12px 16px 4px;
      font-size: 13px;
      color: var(--iu-muted);
    }
    #${APP_ID} .iu-search-row {
      padding: 8px 16px;
    }
    #${APP_ID} .iu-search {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      border: 1px solid var(--iu-line);
      border-radius: 8px;
      background: var(--iu-bg-2);
      color: var(--iu-text);
      transition: border-color 0.15s;
    }
    #${APP_ID} .iu-search:focus { border-color: var(--iu-accent); }
    #${APP_ID} .iu-textarea {
      width: 100%;
      margin-top: 12px;
      padding: 8px 12px;
      border: 1px solid var(--iu-line);
      border-radius: 8px;
      background: var(--iu-bg-2);
      color: var(--iu-text);
      font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
      resize: vertical;
    }
    #${APP_ID} .iu-textarea:focus { border-color: var(--iu-accent); outline: none; }
    #${APP_ID} .iu-search::-webkit-search-cancel-button { filter: opacity(0.6); cursor: pointer; }

    #${APP_ID} .iu-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 0 16px 10px;
    }
    #${APP_ID} .iu-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border: 1px solid var(--iu-line);
      border-radius: 999px;
      background: transparent;
      color: var(--iu-muted);
      font-size: 12px;
      transition: border-color 0.15s, color 0.15s, background 0.15s;
    }
    #${APP_ID} .iu-chip:hover { border-color: var(--iu-line-strong); color: var(--iu-text); }
    #${APP_ID} .iu-chip--on { background: rgba(240,80,138,0.12); border-color: rgba(240,80,138,0.5); color: var(--iu-accent-2); }
    #${APP_ID} .iu-chip-tick { display: inline-grid; place-items: center; width: 12px; height: 12px; }
    #${APP_ID} .iu-chip-tick svg { width: 12px; height: 12px; }

    #${APP_ID} .iu-list {
      flex: 1 1 auto;
      min-height: 100px;
      max-height: 50vh;
      overflow-y: auto;
      overscroll-behavior: contain;
      border-top: 1px solid var(--iu-line);
      border-bottom: 1px solid var(--iu-line);
    }
    #${APP_ID} .iu-list-empty {
      padding: 30px 20px;
      text-align: center;
      color: var(--iu-muted);
      font-size: 13px;
    }
    #${APP_ID} .iu-row {
      display: grid;
      grid-template-columns: 18px 36px 1fr auto;
      gap: 10px;
      padding: 8px 16px;
      align-items: center;
      cursor: pointer;
      border-bottom: 1px solid rgba(255,255,255,0.04);
      transition: background 0.1s;
    }
    #${APP_ID} .iu-row:hover { background: rgba(247,244,239,0.04); }
    #${APP_ID} .iu-row:focus-visible { outline: 2px solid var(--iu-accent); outline-offset: -2px; }
    #${APP_ID} .iu-row--selected { background: rgba(240,80,138,0.14); box-shadow: inset 3px 0 0 var(--iu-accent); }
    #${APP_ID} .iu-row--selected:hover { background: rgba(240,80,138,0.2); }
    #${APP_ID} .iu-row:last-child { border-bottom: none; }
    #${APP_ID} .iu-row--hidden { opacity: 0.55; }
    #${APP_ID} .iu-row-check {
      width: 16px;
      height: 16px;
      accent-color: var(--iu-accent);
      cursor: pointer;
      margin: 0;
    }
    #${APP_ID} .iu-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      object-fit: cover;
      background: var(--iu-bg-3);
    }
    #${APP_ID} .iu-row-text { min-width: 0; }
    #${APP_ID} .iu-row-name {
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 13px;
      font-weight: 500;
    }
    #${APP_ID} .iu-row-name > a {
      color: var(--iu-text);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #${APP_ID} .iu-row-name a:hover { color: var(--iu-accent-2); }
    #${APP_ID} .iu-row-sub {
      font-size: 12px;
      color: var(--iu-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${APP_ID} .iu-row-actions {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    #${APP_ID} .iu-icon-btn {
      display: inline-grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--iu-muted);
      transition: background 0.15s, color 0.15s;
    }
    #${APP_ID} .iu-icon-btn:hover { background: var(--iu-bg-2); color: var(--iu-text); }
    #${APP_ID} .iu-text-btn {
      width: auto;
      padding: 0 8px;
      font-size: 11px;
      font-weight: 500;
    }
    #${APP_ID} .iu-tag {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 600;
      background: rgba(255,255,255,0.06);
      color: var(--iu-muted);
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    #${APP_ID} .iu-tag--blue { background: rgba(240,80,138,0.15); color: var(--iu-accent-2); }
    #${APP_ID} .iu-tag--green { background: rgba(34,197,94,0.15); color: var(--iu-success); }
    #${APP_ID} .iu-tag--red { background: rgba(240,106,93,0.15); color: var(--iu-danger-text); }

    #${APP_ID} .iu-actionbar {
      flex-shrink: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      background: var(--iu-bg);
      border-top: 1px solid var(--iu-line);
    }
    #${APP_ID} .iu-actionbar-left,
    #${APP_ID} .iu-actionbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    #${APP_ID} .iu-muted { color: var(--iu-muted); font-size: 12px; }

    #${APP_ID} .iu-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.55);
      display: grid;
      place-items: center;
      padding: 20px;
      z-index: 1;
    }
    #${APP_ID} .iu-dialog {
      width: 100%;
      max-width: 380px;
      background: var(--iu-bg);
      border: 1px solid var(--iu-line);
      border-radius: 12px;
      padding: 18px;
      box-shadow: 0 30px 80px rgba(0,0,0,0.55);
    }
    #${APP_ID} .iu-dialog h3 { margin: 0 0 8px; font-size: 16px; }
    #${APP_ID} .iu-dialog p { margin: 0 0 14px; color: var(--iu-muted); font-size: 13px; }
    #${APP_ID} .iu-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    #${APP_ID} .iu-dialog-actions [data-extra] { margin-right: auto; }
    #${APP_ID} .iu-form { display: grid; gap: 8px; max-height: 50vh; overflow-y: auto; padding-right: 4px; }
    #${APP_ID} .iu-field { display: grid; grid-template-columns: 1fr 110px; align-items: center; gap: 10px; font-size: 12px; color: var(--iu-muted); }
    #${APP_ID} .iu-field input {
      height: 32px;
      padding: 0 10px;
      border: 1px solid var(--iu-line);
      border-radius: 6px;
      background: var(--iu-bg-2);
      color: var(--iu-text);
    }
    #${APP_ID} .iu-field input:focus { border-color: var(--iu-accent); }

    #${APP_ID} .iu-toast {
      position: absolute;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      padding: 8px 14px;
      background: rgba(32,30,26,0.96);
      border: 1px solid var(--iu-line);
      border-radius: 999px;
      font-size: 12px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.35);
      pointer-events: none;
      animation: iu-pop 0.18s ease-out;
    }

    #${APP_ID} .iu-pill {
      position: absolute;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: var(--iu-bg);
      border: 1px solid var(--iu-line);
      color: var(--iu-text);
      border-radius: 999px;
      box-shadow: 0 12px 30px rgba(0,0,0,0.4);
      font-size: 12px;
      font-weight: 500;
      transition: background 0.15s;
      cursor: pointer;
    }
    #${APP_ID} .iu-pill:hover { background: var(--iu-bg-2); }
    #${APP_ID} .iu-pill-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--iu-muted);
    }
    #${APP_ID} .iu-pill-dot--active { background: var(--iu-accent); animation: iu-pulse 1.4s infinite; }
    #${APP_ID} .iu-pill-dot--error { background: var(--iu-danger-text); }
    @keyframes iu-pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }

    @media (max-width: 480px) {
      #${APP_ID} .iu-panel {
        width: calc(100vw - 16px) !important;
        max-height: calc(100vh - 16px) !important;
        left: 8px !important;
        right: 8px !important;
        top: 8px !important;
        bottom: 8px !important;
      }
      #${APP_ID} .iu-list { max-height: none; flex: 1 1 auto; }
    }

    @media (prefers-reduced-motion: reduce) {
      #${APP_ID} *, #${APP_ID} *::before, #${APP_ID} *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  `;

  if (globalThis.__IU_TEST__) {
    globalThis.__IU_TEST__({
      addFollowBackStatus,
      evaluateUnfollowResponse,
      fetchFriendshipList,
      friendshipListUrl,
      igFetch,
      classifyHtmlReply,
      createCheckpoint,
      loadCheckpoint,
      loadTimings,
      checkEachIsCheaper,
      checkEachFollowed,
      fetchProfileCounts,
      followBackStatus,
      parseUsernames,
      scanFromResults,
      bindScanResume,
      showPastedList,
      waitBeforeNextScanPage,
      startScan,
      showResults,
      renderResultsView,
      renderIdleView,
      renderScanView,
      loadLastScan,
      saveLastScan,
      showLastScan,
      getDisplayUsers,
      startUnfollow,
      unmount,
      state,
      interruptibleSleep,
      sleepWithCountdown,
      estimateUnfollowLeftMs,
      formatDuration,
      unfollowTimeText,
      unfollowUser,
      normalizeUser,
      isDefaultAvatar,
      parseRetryAfter,
      I18N,
      t
    });
    return;
  }

  cleanupExisting();
  injectStyles();
  mount();
})();
