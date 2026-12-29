<?php
/**
 * Plugin Name: Zoujj WhatsApp Popup
 * Description: Polite delayed WhatsApp chat card + floating button for the official number, plus a contrast/readability fix for the homepage "Trusted By Thousands" section. No auto-redirect, dismissible, appears 3.5s after page load as a branded full-page dialog on mobile and desktop; stays closed for the rest of the tab session after an explicit close (a new tab/session shows it again).
 * Version: 1.5.1
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action( 'wp_footer', 'zoujj_wa_popup_render', 100 );
function zoujj_wa_popup_render() {
	if ( is_admin() || is_feed() || is_embed() ) {
		return;
	}
	$wa = 'https://wa.me/923334685684?text=' . rawurlencode( 'Assalam o Alaikum Zoujj team, I would like to know more about your matchmaking services.' );
	?>
	<style id="zoujj-wa-popup-css">
		/* Replace the default chat widget with the branded, polite WhatsApp card */
		.wa__btn_popup, .wa__popup_chat_box, .wa__popup_overlay, .wa__stt_offline, [class^="wa__"], [id^="wa__"], #joinchat { display: none !important; }
		.ekit-scroll-to-top, #ekit-scroll-to-top, .scroll-to-top, #scroll-to-top, .back-to-top, #wpfront-scroll-top-container { display: none !important; }

		#zj-wa-root, #zj-wa-root * { box-sizing: border-box; }
		#zj-wa-root { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
		#zj-wa-root .zj-wa-fab {
			display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; border-radius: 50%;
			background: #25d366; color: #fff; text-decoration: none; box-shadow: 0 10px 26px rgba(0, 0, 0, .28);
			transition: transform .15s ease, box-shadow .15s ease;
		}
		#zj-wa-root .zj-wa-fab:hover { transform: scale(1.06); box-shadow: 0 12px 30px rgba(0, 0, 0, .34); }
		#zj-wa-root .zj-wa-fab:focus-visible, #zj-wa-root .zj-wa-cta:focus-visible, #zj-wa-root .zj-wa-close:focus-visible { outline: 3px solid #e6c488; outline-offset: 3px; }
		#zj-wa-root .zj-wa-fab svg { width: 30px; height: 30px; fill: currentColor; }

		#zj-wa-root .zj-wa-card {
			position: absolute; right: 0; bottom: 72px; width: 320px; max-width: calc(100vw - 24px);
			background: #fff; border: 1px solid #eadfd8; border-radius: 18px; overflow: hidden;
			box-shadow: 0 22px 58px rgba(35, 12, 16, .26);
			opacity: 0; transform: translateY(10px); transition: opacity .25s ease, transform .25s ease;
		}
		#zj-wa-root .zj-wa-card[hidden] { display: none !important; }
		#zj-wa-root .zj-wa-card.is-open { opacity: 1; transform: translateY(0); }
		#zj-wa-root .zj-wa-head { display: flex; align-items: center; gap: 10px; padding: 14px 40px 12px 16px; background: linear-gradient(135deg, #6a1824, #96303e); color: #fff; position: relative; }
		#zj-wa-root .zj-wa-logo { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: #e6c488; color: #4b0f16; font-weight: 800; font-size: 16px; flex: 0 0 34px; }
		#zj-wa-root .zj-wa-head strong { display: block; font-size: 14px; line-height: 1.25; }
		#zj-wa-root .zj-wa-head div span { display: block; font-size: 11.5px; opacity: .85; margin-top: 1px; }
		#zj-wa-root .zj-wa-close {
			position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border: 0; border-radius: 50%;
			background: rgba(255, 255, 255, .24); border: 1px solid rgba(255, 255, 255, .35); color: #fff; font-size: 20px; line-height: 1; cursor: pointer;
			display: flex; align-items: center; justify-content: center;
		}
		#zj-wa-root .zj-wa-close:hover { background: rgba(255, 255, 255, .4); }
		#zj-wa-root .zj-wa-body { padding: 14px 16px 14px; }
		#zj-wa-root .zj-wa-title { margin: 0 0 4px; font-size: 14.5px; font-weight: 700; color: #2b1a1c; line-height: 1.35; }
		#zj-wa-root .zj-wa-text { margin: 0 0 12px; font-size: 12.5px; line-height: 1.55; color: #6b5f5a; }
		#zj-wa-root .zj-wa-cta {
			display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 44px;
			background: #25d366; color: #fff; border-radius: 11px; font-weight: 700; font-size: 13.5px; text-decoration: none;
			box-shadow: 0 6px 16px rgba(37, 211, 102, .28);
		}
		#zj-wa-root .zj-wa-cta:hover { background: #1fb857; color: #fff; }
		#zj-wa-root .zj-wa-cta svg { width: 19px; height: 19px; fill: currentColor; }
		#zj-wa-root .zj-wa-note { margin: 8px 0 0; text-align: center; font-size: 10.5px; color: #9b8f89; }
		#zj-wa-root .zj-wa-kicker, #zj-wa-root .zj-wa-urdu, #zj-wa-root .zj-wa-art, #zj-wa-root .zj-wa-perks { display: none; }

		@media (max-width: 480px) {
			#zj-wa-root { right: 12px; bottom: 14px; }
			#zj-wa-root .zj-wa-fab { width: 52px; height: 52px; margin-left: auto; }
		}
		/* Full-page dialog on every screen size (mobile and desktop) */
		html.zj-wa-lock, html.zj-wa-lock body { overflow: hidden !important; }
		html.zj-wa-lock #crisp-chatbox, html.zj-wa-lock .crisp-client, html.zj-wa-lock #crisp-chatbox * { display: none !important; }
		#zj-wa-root .zj-wa-card {
			position: fixed; inset: 0; right: 0; left: 0; top: 0; bottom: 0;
			width: 100%; max-width: none; height: 100vh; height: 100dvh; max-height: none;
			border: 0; border-radius: 0; box-shadow: none;
			display: flex; flex-direction: column; overflow-y: auto;
			background: #fff;
		}
		#zj-wa-root .zj-wa-card[hidden] { display: none !important; }
		#zj-wa-root .zj-wa-head { padding: 20px 70px 18px 20px; flex: 0 0 auto; }
		#zj-wa-root .zj-wa-logo { width: 40px; height: 40px; flex-basis: 40px; font-size: 18px; }
		#zj-wa-root .zj-wa-head strong { font-size: 16px; }
		#zj-wa-root .zj-wa-head div span { font-size: 12.5px; }
		#zj-wa-root .zj-wa-close { top: 16px; right: 14px; width: 44px; height: 44px; font-size: 28px; background: rgba(255, 255, 255, .22); }
		#zj-wa-root .zj-wa-body { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; padding: 28px 22px 34px; }
		#zj-wa-root .zj-wa-title { font-size: 22px; line-height: 1.3; margin-bottom: 10px; }
		#zj-wa-root .zj-wa-text { font-size: 15px; line-height: 1.65; margin-bottom: 22px; }
		#zj-wa-root .zj-wa-cta { min-height: 58px; font-size: 17px; border-radius: 14px; }
		#zj-wa-root .zj-wa-cta svg { width: 24px; height: 24px; }
		#zj-wa-root .zj-wa-note { font-size: 12px; margin-top: 12px; }
		#zj-wa-root.is-open .zj-wa-fab { display: none !important; }
		@media (min-width: 768px) {
			#zj-wa-root .zj-wa-card {
				background:
					radial-gradient(circle at 78% 38%, rgba(230, 196, 136, .20), transparent 44%),
					radial-gradient(circle at 12% 88%, rgba(180, 45, 60, .30), transparent 48%),
					linear-gradient(135deg, #23060a 0%, #4b0f16 55%, #1c0508 100%);
				color: #fff;
			}
			#zj-wa-root .zj-wa-head {
				padding: 14px max(36px, calc((100vw - 1160px) / 2));
				background: linear-gradient(135deg, #6a1824 0%, #96303e 100%);
				border-bottom: 1px solid rgba(230, 196, 136, .45);
			}
			#zj-wa-root .zj-wa-logo { width: 42px; height: 42px; flex-basis: 42px; font-size: 20px; box-shadow: 0 0 0 3px rgba(230, 196, 136, .16); }
			#zj-wa-root .zj-wa-head strong { font-family: Georgia, "Times New Roman", serif; font-size: 19px; letter-spacing: .02em; }
			#zj-wa-root .zj-wa-head div span { font-size: 12px; color: #e6c488; opacity: .95; }
			#zj-wa-root .zj-wa-close { top: 16px; right: max(36px, calc((100vw - 1160px) / 2)); width: 44px; height: 44px; font-size: 28px; background: #fff7e8; color: #4b0f16; border: 1px solid rgba(230, 196, 136, .85); box-shadow: 0 4px 14px rgba(0, 0, 0, .25); }
			#zj-wa-root .zj-wa-close:hover { background: #ffe6bd; color: #2a070c; }
			#zj-wa-root .zj-wa-body {
				flex: 1 1 auto; display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr);
				align-items: center; gap: clamp(24px, 4vw, 56px);
				width: 100%; max-width: 1160px; margin: 0 auto; padding: 20px 36px 24px;
			}
			#zj-wa-root .zj-wa-copy { max-width: 580px; }
			#zj-wa-root .zj-wa-kicker { display: block; margin: 0 0 7px; color: #e6c488; font-family: Georgia, "Times New Roman", serif; font-size: 12px; font-style: italic; letter-spacing: .22em; text-transform: uppercase; }
			#zj-wa-root .zj-wa-title { margin: 0 0 10px; color: #fff; font-family: Georgia, "Times New Roman", serif; font-size: clamp(30px, 3.1vw, 44px); font-weight: 400; line-height: 1.06; letter-spacing: .2px; text-align: left; }
			#zj-wa-root .zj-wa-urdu { display: block; margin: 0 0 12px; text-align: right; font-family: "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Noto Naskh Arabic", Tahoma, Georgia, serif; }
			#zj-wa-root .zj-wa-urdu-lead { margin: 0 0 0; color: #e6c488; font-size: clamp(23px, 2.2vw, 30px); line-height: 1.65; font-weight: 700; }
			#zj-wa-root .zj-wa-urdu-lines { margin: 0; color: rgba(255, 255, 255, .88); font-size: clamp(14px, 1.35vw, 18px); line-height: 1.75; font-weight: 500; }
			#zj-wa-root .zj-wa-text { margin: 0 0 16px; color: rgba(255, 255, 255, .78); font-size: 15.5px; line-height: 1.6; text-align: left; }
			#zj-wa-root .zj-wa-cta {
				width: 100%; max-width: 440px; min-height: 62px; border-radius: 14px; padding: 0 24px;
				background: linear-gradient(135deg, #e9c98f 0%, #c9974b 100%); color: #3b0b12;
				font-size: 17.5px; font-weight: 800; letter-spacing: .01em; gap: 10px;
				box-shadow: 0 14px 34px rgba(0, 0, 0, .35), inset 0 1px 0 rgba(255, 255, 255, .35);
			}
			#zj-wa-root .zj-wa-cta:hover { background: linear-gradient(135deg, #f3d8a5 0%, #d8a85d 100%); color: #2a070c; }
			#zj-wa-root .zj-wa-cta svg { width: 24px; height: 24px; }
			#zj-wa-root .zj-wa-note { margin: 8px 0 0; text-align: left; font-size: 12px; color: rgba(255, 255, 255, .45); }
			#zj-wa-root .zj-wa-art { display: flex; align-items: center; justify-content: center; gap: 18px; position: relative; }
			#zj-wa-root .zj-wa-art::before { content: ""; position: absolute; inset: 10% 8%; border-radius: 50%; background: radial-gradient(circle, rgba(230, 196, 136, .28), transparent 68%); filter: blur(22px); pointer-events: none; }
			#zj-wa-root .zj-wa-arch { position: relative; width: clamp(135px, 13.5vw, 185px); aspect-ratio: 3 / 4.3; border-radius: 999px 999px 22px 22px; overflow: hidden; border: 2px solid rgba(230, 196, 136, .75); box-shadow: 0 26px 50px rgba(0, 0, 0, .45), 0 0 0 7px rgba(230, 196, 136, .08); flex: none; }
			#zj-wa-root .zj-wa-arch img { width: 100%; height: 100%; object-fit: cover; display: block; }
			#zj-wa-root .zj-wa-arch-2 { transform: translateY(22px); width: clamp(118px, 11.5vw, 162px); }
			#zj-wa-root .zj-wa-perks {
				display: flex; align-items: center; justify-content: center; gap: clamp(20px, 4vw, 64px); flex-wrap: wrap;
				padding: 10px 36px; background: rgba(18, 4, 8, .62); border-top: 1px solid rgba(230, 196, 136, .2);
				color: rgba(255, 255, 255, .88); font-size: 12px; font-weight: 600;
			}
			#zj-wa-root .zj-wa-perks span { display: inline-flex; align-items: center; gap: 10px; }
			#zj-wa-root .zj-wa-perks i { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: linear-gradient(135deg, #e9c98f, #c9974b); color: #3b0b12; font-style: normal; font-weight: 900; font-size: 12px; flex: none; }
		}
		@media (prefers-reduced-motion: reduce) {
			#zj-wa-root .zj-wa-card, #zj-wa-root .zj-wa-fab { transition: none; }
		}

		/* Homepage "Trusted By Thousands" section: readable text over the photo on every device */
		body .elementor .elementor-element.elementor-element-74dfa890 {
			position: relative; overflow: hidden;
			background-image: url("https://zoujj.com/wp-content/uploads/2026/07/Trusted-By-Thousands-Section-Image.jpeg") !important;
			background-size: cover !important; background-position: center center !important;
			background-repeat: no-repeat !important; background-attachment: scroll !important;
		}
		body .elementor .elementor-element.elementor-element-74dfa890::before {
			content: ""; position: absolute; inset: 0; display: block; pointer-events: none;
			background: linear-gradient(180deg, rgba(22, 7, 11, .72) 0%, rgba(22, 7, 11, .64) 100%) !important;
			opacity: 1 !important; z-index: 0;
		}
		body .elementor .elementor-element.elementor-element-74dfa890 > .e-con-inner { position: relative; z-index: 1; }
		body .elementor .elementor-element.elementor-element-74dfa890 .elementor-heading-title,
		body .elementor .elementor-element.elementor-element-74dfa890 .elementor-widget-text-editor,
		body .elementor .elementor-element.elementor-element-74dfa890 .elementor-widget-text-editor p {
			color: #ffffff !important; text-shadow: 0 2px 14px rgba(0, 0, 0, .6);
		}
		body .elementor .elementor-element.elementor-element-74dfa890 .elementor-heading-title {
			font-size: clamp(24px, 3.6vw, 42px) !important; line-height: 1.22 !important;
		}
		body .elementor .elementor-element.elementor-element-74dfa890 .elementor-widget-text-editor {
			max-width: 760px; margin-left: auto; margin-right: auto; font-size: clamp(14px, 1.3vw, 18px) !important; line-height: 1.6 !important;
		}
		@media (max-width: 767px) {
			body .elementor .elementor-element.elementor-element-74dfa890 { padding: 3.2em 1.1em !important; background-position: center center !important; }
			body .elementor .elementor-element.elementor-element-74dfa890 .elementor-heading-title { font-size: 26px !important; line-height: 1.25 !important; }
			body .elementor .elementor-element.elementor-element-74dfa890 .elementor-widget-text-editor { font-size: 15px !important; line-height: 1.65 !important; }
		}
	</style>

	<div id="zj-wa-root">
		<div class="zj-wa-card" id="zj-wa-card" role="dialog" aria-label="Chat with Zoujj on WhatsApp" hidden>
			<div class="zj-wa-head">
				<span class="zj-wa-logo" aria-hidden="true">Z</span>
				<div>
					<strong>Zoujj (Matchmaking)</strong>
					<span>Assalam o Alaikum</span>
				</div>
				<button type="button" class="zj-wa-close" id="zj-wa-close" aria-label="Close WhatsApp popup">&times;</button>
			</div>
			<div class="zj-wa-body">
				<div class="zj-wa-copy">
					<p class="zj-wa-kicker">Zoujj (Matchmaking)</p>
					<p class="zj-wa-title">Need help finding your perfect life partner?</p>
					<div class="zj-wa-urdu" dir="rtl" lang="ur">
						<p class="zj-wa-urdu-lead">ہم رشتوں کو ملاتے ہیں</p>
						<p class="zj-wa-urdu-lines">دیکھتے سوچتے مت رہیں، ZOUJJ کے ساتھ آئیں،<br />بروقت فیصلہ کریں اور اپنا شریک حیات پائیں۔</p>
					</div>
					<p class="zj-wa-text">Message our team on WhatsApp for guidance on profiles, packages and the next step.</p>
					<a class="zj-wa-cta" href="<?php echo esc_url( $wa ); ?>" target="_blank" rel="noopener noreferrer">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.82 14.01c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.06.92 2.21.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.31.4-.44.53-.15.15-.3.31-.13.61.17.3.76 1.26 1.63 2.04 1.12 1 2.06 1.31 2.36 1.46.3.15.47.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.23.57.35.07.13.07.73-.18 1.43Z"/></svg>
						Chat on WhatsApp
					</a>
					<p class="zj-wa-note">No spam. We usually reply within a few hours.</p>
				</div>
				<div class="zj-wa-art" aria-hidden="true">
					<div class="zj-wa-arch zj-wa-arch-1"><img src="https://zoujj.com/wp-content/uploads/2026/07/Hero-Section-Image-1-768x1153.jpeg" alt="" loading="lazy" /></div>
					<div class="zj-wa-arch zj-wa-arch-2"><img src="https://zoujj.com/wp-content/uploads/2026/07/Hero-Section-Image-2-768x960.jpeg" alt="" loading="lazy" /></div>
				</div>
			</div>
			<div class="zj-wa-perks" aria-hidden="true">
				<span><i>✓</i>Trusted Matrimonial Platform</span>
				<span><i>✓</i>Genuine Marriage Seekers</span>
				<span><i>✓</i>Safe &amp; Secure Matchmaking</span>
				<span><i>✓</i>Compatible Partner Discovery</span>
			</div>
		</div>
		<a class="zj-wa-fab" id="zj-wa-fab" href="<?php echo esc_url( $wa ); ?>" target="_blank" rel="noopener noreferrer" aria-label="Chat with Zoujj on WhatsApp">
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.82 14.01c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.06.92 2.21.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.31.4-.44.53-.15.15-.3.31-.13.61.17.3.76 1.26 1.63 2.04 1.12 1 2.06 1.31 2.36 1.46.3.15.47.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.23.57.35.07.13.07.73-.18 1.43Z"/></svg>
		</a>
	</div>
	<script id="zoujj-wa-popup-js">
	(function () {
		var root = document.getElementById('zj-wa-root');
		var card = document.getElementById('zj-wa-card');
		var closeBtn = document.getElementById('zj-wa-close');
		if (!root || !card || !closeBtn) { return; }
		function hide() {
			card.classList.remove('is-open');
			root.classList.remove('is-open');
			document.documentElement.classList.remove('zj-wa-lock');
			card.setAttribute('hidden', '');
		}
		function show() {
			card.removeAttribute('hidden');
			root.classList.add('is-open');
			document.documentElement.classList.add('zj-wa-lock');
			requestAnimationFrame(function () { card.classList.add('is-open'); });
		}
		closeBtn.addEventListener('click', function () {
			hide();
			// Only remember the close for this tab session, so a fresh visit or new tab shows the popup again.
			try { window.sessionStorage.setItem('zj_wa_closed', '1'); } catch (e) {}
		});
		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape' && !card.hasAttribute('hidden')) { hide(); }
		});
		var closedThisSession = false;
		try { closedThisSession = window.sessionStorage.getItem('zj_wa_closed') === '1'; } catch (e) {}
		if (!closedThisSession) {
			window.setTimeout(show, 3500);
		}
	})();
	</script>
	<?php
}
