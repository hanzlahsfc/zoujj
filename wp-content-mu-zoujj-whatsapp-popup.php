<?php
/**
 * Plugin Name: Zoujj WhatsApp Popup
 * Description: Polite delayed WhatsApp chat card + floating button for the official number, plus a contrast/readability fix for the homepage "Trusted By Thousands" section. No auto-redirect, dismissible, appears 3.5s after page load as a full-page dialog on mobile and desktop; stays closed for the rest of the tab session after an explicit close (a new tab/session shows it again).
 * Version: 1.4.0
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
		#zj-wa-root .zj-wa-head { display: flex; align-items: center; gap: 10px; padding: 14px 40px 12px 16px; background: linear-gradient(135deg, #4b0f16, #7a1c2b); color: #fff; position: relative; }
		#zj-wa-root .zj-wa-logo { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: #e6c488; color: #4b0f16; font-weight: 800; font-size: 16px; flex: 0 0 34px; }
		#zj-wa-root .zj-wa-head strong { display: block; font-size: 14px; line-height: 1.25; }
		#zj-wa-root .zj-wa-head span { display: block; font-size: 11.5px; opacity: .85; margin-top: 1px; }
		#zj-wa-root .zj-wa-close {
			position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border: 0; border-radius: 50%;
			background: rgba(255, 255, 255, .14); color: #fff; font-size: 20px; line-height: 1; cursor: pointer;
			display: flex; align-items: center; justify-content: center;
		}
		#zj-wa-root .zj-wa-close:hover { background: rgba(255, 255, 255, .26); }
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
		#zj-wa-root .zj-wa-head span { font-size: 12.5px; }
		#zj-wa-root .zj-wa-close { top: 16px; right: 14px; width: 44px; height: 44px; font-size: 28px; background: rgba(255, 255, 255, .22); }
		#zj-wa-root .zj-wa-body { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; padding: 28px 22px 34px; }
		#zj-wa-root .zj-wa-title { font-size: 22px; line-height: 1.3; margin-bottom: 10px; }
		#zj-wa-root .zj-wa-text { font-size: 15px; line-height: 1.65; margin-bottom: 22px; }
		#zj-wa-root .zj-wa-cta { min-height: 54px; font-size: 16px; border-radius: 14px; }
		#zj-wa-root .zj-wa-cta svg { width: 22px; height: 22px; }
		#zj-wa-root .zj-wa-note { font-size: 12px; margin-top: 12px; }
		#zj-wa-root.is-open .zj-wa-fab { display: none !important; }
		@media (min-width: 768px) {
			#zj-wa-root .zj-wa-head { padding: 24px 84px 22px 34px; }
			#zj-wa-root .zj-wa-logo { width: 46px; height: 46px; flex-basis: 46px; font-size: 21px; }
			#zj-wa-root .zj-wa-head strong { font-size: 19px; }
			#zj-wa-root .zj-wa-head span { font-size: 13.5px; }
			#zj-wa-root .zj-wa-close { top: 20px; right: 24px; width: 46px; height: 46px; font-size: 28px; }
			#zj-wa-root .zj-wa-body { align-items: center; padding: 40px 24px 48px; }
			#zj-wa-root .zj-wa-title { width: 100%; max-width: 620px; font-size: 32px; line-height: 1.25; margin-bottom: 12px; text-align: left; }
			#zj-wa-root .zj-wa-text { width: 100%; max-width: 620px; font-size: 17px; line-height: 1.65; margin-bottom: 26px; text-align: left; }
			#zj-wa-root .zj-wa-cta { width: 100%; max-width: 620px; min-height: 58px; font-size: 17px; border-radius: 14px; }
			#zj-wa-root .zj-wa-cta svg { width: 23px; height: 23px; }
			#zj-wa-root .zj-wa-note { font-size: 13px; margin-top: 14px; }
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
				<p class="zj-wa-title">Need help finding your perfect life partner?</p>
				<p class="zj-wa-text">Message our team on WhatsApp for guidance on packages, profiles and the next step.</p>
				<a class="zj-wa-cta" href="<?php echo esc_url( $wa ); ?>" target="_blank" rel="noopener noreferrer">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.82 14.01c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.06.92 2.21.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.31.4-.44.53-.15.15-.3.31-.13.61.17.3.76 1.26 1.63 2.04 1.12 1 2.06 1.31 2.36 1.46.3.15.47.13.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.23.57.35.07.13.07.73-.18 1.43Z"/></svg>
					Chat on WhatsApp
				</a>
				<p class="zj-wa-note">No spam. We usually reply within a few hours.</p>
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
