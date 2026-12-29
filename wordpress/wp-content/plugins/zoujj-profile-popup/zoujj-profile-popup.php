<?php
/**
 * Plugin Name: Zoujj Site Kit
 * Description: Custom branded header, footer and profile-request popup for zoujj.com — replaces Elementor Pro dependencies.
 * Version: 1.7.0
 */

/* Save photos only with the final, eligible profession. */
function zj_no_profile_photos($profession) {
  return in_array(trim($profession), ['Armed Forces / Law Enforcement', 'Aviation Professional'], true);
}
function zj_store_popup_photo($file) {
  if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    wp_send_json_error(['message' => 'Upload error.'], 400);
  }
  if (($file['size'] ?? 0) > 5 * 1024 * 1024) {
    wp_send_json_error(['message' => 'Photo must be 5MB or smaller.'], 400);
  }
  $tmp = $file['tmp_name'] ?? '';
  if (!$tmp || !is_uploaded_file($tmp)) {
    wp_send_json_error(['message' => 'Invalid upload.'], 400);
  }
  $check = wp_check_filetype_and_ext($tmp, $file['name'] ?? '');
  $ext = strtolower((string) ($check['ext'] ?? ''));
  $type = (string) ($check['type'] ?? '');
  $allowed = [
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png'  => 'image/png',
    'webp' => 'image/webp',
  ];
  if (!isset($allowed[$ext]) || $allowed[$ext] !== $type) {
    wp_send_json_error(['message' => 'Please upload a JPG, PNG or WebP image.'], 400);
  }
  if (@getimagesize($tmp) === false) {
    wp_send_json_error(['message' => 'The file is not a valid image.'], 400);
  }
  require_once ABSPATH . 'wp-admin/includes/file.php';
  require_once ABSPATH . 'wp-admin/includes/media.php';
  require_once ABSPATH . 'wp-admin/includes/image.php';
  $file['name'] = wp_generate_uuid4() . '.' . $ext;
  $moved = wp_handle_upload($file, ['test_form' => false, 'mimes' => $allowed]);
  if (!is_array($moved) || isset($moved['error']) || empty($moved['file']) || empty($moved['url'])) {
    wp_send_json_error(['message' => 'Upload failed.'], 400);
  }
  $attachment = [
    'post_mime_type' => $moved['type'] ?? $type,
    'post_title'     => 'Zoujj profile photo',
    'post_content'   => '',
    'post_status'    => 'inherit',
  ];
  $attach_id = wp_insert_attachment($attachment, $moved['file']);
  if (!$attach_id || is_wp_error($attach_id)) {
    wp_send_json_error(['message' => 'Could not save photo.'], 500);
  }
  $meta = wp_generate_attachment_metadata((int) $attach_id, $moved['file']);
  if (is_array($meta)) {
    wp_update_attachment_metadata((int) $attach_id, $meta);
  }
  return $moved['url'];
}


defined('ABSPATH') || exit;

/* ---------- events ---------- */
// Event slugs are lowercase words joined by single hyphens, e.g. "gulshan-ravi-27-dec".
function zj_event_slug_valid($slug) {
  $slug = (string) $slug;
  return $slug !== '' && strlen($slug) <= 80 && preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) === 1;
}
function zj_event_slug_clean($slug) {
  $slug = strtolower(trim(sanitize_text_field((string) $slug)));
  return zj_event_slug_valid($slug) ? $slug : '';
}

// [zoujj_event_button slug="gulshan-ravi-27-dec" label="Register for the Gulshan Ravi event"]
add_shortcode('zoujj_event_button', function ($atts) {
  $a = shortcode_atts(array(
    'slug'  => '',
    'label' => 'Register for this event',
  ), $atts, 'zoujj_event_button');
  $slug = zj_event_slug_clean($a['slug']);
  if ($slug === '') return '';
  $label = trim((string) $a['label']);
  if ($label === '') $label = 'Register for this event';
  return '<a class="zj-event-btn" href="' . esc_url('https://app.zoujj.com/events/' . $slug) . '">' . esc_html($label) . '</a>';
});

/* ---------- styles ---------- */
// Home-visit charges box: amount only, updated price (client request — REST edit unavailable).
add_filter('the_content', function ($content) {
  if (!is_page('home-visit')) return $content;
  $content = preg_replace('#<div[^>]*>Flat Fee[^<]*</div>#', '', $content);
  $content = str_replace('PKR 5,000', 'PKR 2,900', $content);
  return $content;
}, 20);

// Client batch 3: hero button wording + skill counters start from 60 instead of 0 (front page only).
add_filter('the_content', function ($content) {
  if (!is_front_page()) return $content;
  $content = str_replace('elementor-button-text">Fill Your Form<', 'elementor-button-text">Create Your Form<', $content);
  $content = preg_replace('#(<span class="number-percentage" data-value="\d+" data-animation-duration="\d+">)0<#', '${1}60<', $content);
  return $content;
}, 20);

// Old Elementor form page superseded: send /profile/ to the app signup.
add_action('template_redirect', function () {
  $path = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
  if ($path === 'profile') {
    wp_redirect('https://app.zoujj.com/signup', 302);
    exit;
  }
}, 0);

// Meta Pixel scaffold. Outputs nothing until a numeric ID is saved in the
// zj_meta_pixel_id option, so it is safe to ship before the client sends one.
add_action('wp_head', function () {
  $pixel_id = trim((string) get_option('zj_meta_pixel_id', ''));
  if (!preg_match('/^\d{5,20}$/', $pixel_id)) return;
  ?>
  <script>
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init','<?php echo esc_js($pixel_id); ?>');
  fbq('track','PageView');
  </script>
  <noscript><img height="1" width="1" style="display:none" alt=""
  src="https://www.facebook.com/tr?id=<?php echo esc_attr($pixel_id); ?>&amp;ev=PageView&amp;noscript=1"/></noscript>
  <?php
}, 5);

add_action('wp_head', function () {
    ?>
    <style>
    #zjpop{display:none!important}
    /* Mobile readability: the theme clamps these two blocks at 3 lines and
       drops to 13px / 11.5px on phones. Client asked for full, readable text. */
    @media(max-width:767px){
      .zjr-slide p.zjr-lead,body .zjr-lead{font-size:15px!important;line-height:1.6!important;display:block!important;
        -webkit-line-clamp:unset!important;-webkit-box-orient:initial!important;overflow:visible!important;max-height:none!important}
      .zjr-trust p,body .zjr-trust p{font-size:14px!important;line-height:1.6!important;display:block!important;
        -webkit-line-clamp:unset!important;-webkit-box-orient:initial!important;overflow:visible!important;max-height:none!important}
    }
    #site-header,.site-footer,.ast-footer{display:none!important}
    /* header */
    .zjhdr{position:sticky;top:0;z-index:999990;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.10)}
    body.admin-bar .zjhdr{top:32px}
    @media(max-width:782px){body.admin-bar .zjhdr{top:46px}}
    @media(max-width:600px){body.admin-bar .zjhdr{top:0}}
    .zjhdr__in{max-width:1400px;margin:0 auto;padding:10px 4%;display:flex;align-items:center;justify-content:space-between;gap:20px}
    .zjhdr__logo img{height:52px;width:auto;display:block}
    .zjhdr__nav{display:flex;align-items:center;gap:26px;flex-wrap:wrap}
    .zjhdr__nav a{color:#440D10;text-decoration:none;font-size:14.5px;font-weight:600;letter-spacing:.3px}
    .zjhdr__nav a:hover{color:#C89546}
    .zjhdr__btn{background:#440D10;color:#fff!important;padding:9px 20px;border-radius:8px}
    .zjhdr__btn:hover{background:#5a1518;color:#fff!important}
    /* One account control: "Sign Up / Login" opens both destinations */
    .zjhdr__acct{position:relative}
    .zjhdr__acct>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:7px;
      background:#440D10;color:#fff;padding:9px 20px;border-radius:8px;font-size:14.5px;font-weight:600;letter-spacing:.3px;white-space:nowrap}
    .zjhdr__acct>summary::-webkit-details-marker{display:none}
    .zjhdr__acct>summary::marker{content:""}
    .zjhdr__acct>summary:hover,.zjhdr__acct[open]>summary{background:#5a1518}
    .zjhdr__acct>summary::after{content:"";width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;opacity:.8}
    .zjhdr__acct__menu{position:absolute;right:0;top:calc(100% + 8px);min-width:190px;z-index:999991;
      background:#fff;border:1px solid #eadfdc;border-radius:10px;box-shadow:0 12px 28px rgba(0,0,0,.14);
      padding:6px;display:flex;flex-direction:column;gap:2px}
    .zjhdr__acct__menu a{color:#440D10;text-decoration:none;font-size:14px;font-weight:600;padding:10px 12px;border-radius:8px;display:block;letter-spacing:.3px}
    .zjhdr__acct__menu a:hover{background:#faf2f4;color:#C89546}
    @media(min-width:861px){
      /* The vertical right rail is replaced by the header's single "Sign Up / Login" control. */
      .zjr-float-rail .zjr-rail-pill--primary,
      .zjr-float-rail .zjr-rail-pill--light{display:none!important}
    }
    /* About page: client asked to remove both Discover More buttons. */
    .elementor-element-7df6754f,.elementor-element-280073a{display:none!important}
    /* Homepage hero “Fill Your Form” — larger, higher-contrast (Elementor widget 6896636c) */
    .elementor-element-6896636c .elementor-button{
      font-size:22px!important;line-height:1.2!important;padding:20px 44px!important;min-height:64px;
      border-radius:14px!important;background:#440D10!important;color:#fff!important;font-weight:700!important;
      letter-spacing:.2px;box-shadow:0 8px 24px rgba(68,13,16,.38);display:inline-flex!important;align-items:center;justify-content:center;
    }
    .elementor-element-6896636c .elementor-button:hover{background:#5a1518!important;color:#fff!important}
    .elementor-element-6896636c .elementor-button .elementor-button-content-wrapper{font-size:inherit}
    @media(max-width:767px){
      .elementor-element-6896636c .elementor-button{font-size:20px!important;padding:18px 28px!important;width:100%;box-sizing:border-box}
    }
    .zj-float-cta{display:none}
    @media(max-width:767px){
      .zj-float-cta{display:block;position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:999980;
        background:#440D10;color:#fff!important;text-align:center;padding:16px 20px;font-size:18px;font-weight:700;
        border-radius:14px;text-decoration:none!important;box-shadow:0 8px 28px rgba(0,0,0,.3)}
      .zj-float-cta:hover{background:#5a1518;color:#fff!important}
      body.zj-form-open .zj-float-cta,body.zj-bar-off .zj-float-cta{display:none!important}
      /* declutter: hide only the WhatsApp text tooltip on mobile (green button stays) */
      body.home .wa__btn_popup .wa__btn_popup_txt{display:none!important}
      /* keep floating chat widgets above the sticky bar (bar top ~70px + safe area); widgets stay visible */
      body.home:not(.zj-bar-off) .wa__btn_popup{bottom:calc(86px + env(safe-area-inset-bottom,0px))!important}
      body.home:not(.zj-bar-off) .wa__popup_chat_box{bottom:calc(158px + env(safe-area-inset-bottom,0px))!important}
      body.home:not(.zj-bar-off) #zanderio-widget-host{position:fixed!important;top:0!important;left:0!important;right:0!important;
        bottom:calc(70px + env(safe-area-inset-bottom,0px))!important;transform:translateZ(0);pointer-events:none;z-index:2147482990}
    }
    .zjhdr__burger{display:none;background:none;border:1.5px solid #440D10;border-radius:8px;padding:8px 12px;font-size:18px;color:#440D10;cursor:pointer;line-height:1}
    .zjhdr__mob{display:none;background:#fff;border-top:1px solid #eee;padding:10px 4% 16px;flex-direction:column;gap:2px}
    .zjhdr__mob a{color:#440D10;text-decoration:none;font-size:15px;font-weight:600;padding:11px 4px;border-bottom:1px solid #f3eeee;display:block}
    .zjhdr__mob a:last-child{border-bottom:none}
    @media(max-width:860px){.zjhdr__nav{gap:14px}.zjhdr__nav a{font-size:13px}.zjhdr__logo img{height:42px}}
    @media(max-width:560px){
      .zjhdr__nav{display:none}
      .zjhdr__burger{display:inline-block}
      .zjhdr__in{padding:8px 4%}
      .zjhdr__mob.open{display:flex}
      /* open the mobile menu where the user is (fixed under the sticky header), not at page top */
      .zjhdr__mob{position:fixed;left:0;right:0;top:58px;z-index:999989;max-height:calc(100vh - 58px);overflow-y:auto;box-shadow:0 12px 24px rgba(0,0,0,.14)}
    }
    .elementor-widget-elementskit-progressbar .skill-track{width:60%}
    /* footer */
    .zjftr{background:#FFFFFF!important;color:#3a2a2a!important;margin-top:60px;border-top:1px solid #eadfdc}
    .zjftr__top{max-width:1400px;margin:0 auto;padding:60px 4% 40px;display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr 1.4fr;gap:40px}
    .zjftr__brand img{max-width:150px;display:block;margin-bottom:16px}
    .zjftr__brand p{font-size:14px;line-height:1.7;color:#3a2a2a!important;margin:0}
    .zjftr h4{color:#440D10!important;font-size:16px;margin:0 0 16px;letter-spacing:.5px}
    .zjftr ul{list-style:none;margin:0;padding:0}
    .zjftr ul li{margin-bottom:10px;font-size:14px;color:#3a2a2a}
    .zjftr ul li a{color:#440D10!important;text-decoration:none}
    .zjftr ul li a:hover{color:#C89546!important}
    .zjftr__map iframe{width:100%;height:140px;border:0;border-radius:8px;filter:grayscale(.3)}
    .zjftr__bar{background:#faf6f5!important;border-top:1px solid #eadfdc;padding:18px 4%;text-align:center;font-size:13px;color:#5a4646!important}
    .zjftr__bar a{color:#440D10!important;text-decoration:none;margin:0 4px}
    .zjftr__bar a:hover{color:#C89546!important}
    @media(max-width:960px){.zjftr__top{grid-template-columns:1fr 1fr}}
    @media(max-width:560px){.zjftr__top{grid-template-columns:1fr;padding:40px 5% 30px}}
    /* Global footer (.zjr-ftr): the bottom bar repeated the Legal & Contact column — keep only the copyright line. */
    .zjr-ftr-bot .zjr-legal-nav{display:none!important}
    /* Event CTA shortcode [zoujj_event_button] — maroon pill button */
    .zj-event-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#440D10;color:#fff!important;
      text-decoration:none!important;font-weight:700;font-size:16px;line-height:1.2;padding:15px 34px;border-radius:999px;
      box-shadow:0 6px 18px rgba(68,13,16,.28);transition:background .18s ease,transform .18s ease}
    .zj-event-btn:hover{background:#5a1518;color:#fff!important;transform:translateY(-1px)}
    @media(max-width:600px){.zj-event-btn{width:100%;box-sizing:border-box;text-align:center}}
    </style>
    <?php
});

/* ---------- header ---------- */
add_action('wp_body_open', function () {
    ?>
    <div class="zjhdr"><div class="zjhdr__in">
      <a class="zjhdr__logo" href="/"><img src="/wp-content/uploads/2026/07/Zoujj-Logo.png" alt="Zoujj"></a>
      <nav class="zjhdr__nav">
        <a href="/">Home</a><a href="/home-visit/">Book a Home Visit</a><a href="/about/">About</a>
        <a href="/profile/">Profile</a><a href="/consultation/">Consultation</a>
        <a href="https://app.zoujj.com/packages">Packages</a><a href="/contact/">Contact</a>
        <details class="zjhdr__acct" id="zjhdr-acct">
          <summary aria-label="Sign Up or Login">Sign Up / Login</summary>
          <div class="zjhdr__acct__menu">
            <a href="https://app.zoujj.com/signup">Sign Up</a>
            <a href="https://app.zoujj.com/login">Login</a>
          </div>
        </details>
      </nav>
      <button class="zjhdr__burger" onclick="var m=document.getElementById('zjmob');m.style.top=Math.max(0,this.closest('.zjhdr').getBoundingClientRect().bottom)+'px';m.classList.toggle('open')" aria-label="Menu">&#9776;</button>
    </div></div>
    <nav class="zjhdr__mob" id="zjmob">
      <a href="/">Home</a><a href="/home-visit/">Book a Home Visit</a><a href="/about/">About</a>
      <a href="/profile/">Profile</a><a href="/consultation/">Consultation</a>
      <a href="https://app.zoujj.com/packages">Packages</a><a href="/contact/">Contact</a>
      <a href="https://app.zoujj.com/signup">Sign Up</a>
      <a href="https://app.zoujj.com/login">Login</a>
    </nav>
    <script>
    document.addEventListener('click', function (e) {
      var d = document.getElementById('zjhdr-acct');
      if (d && d.open && !d.contains(e.target)) { d.open = false; }
    });
    </script>
    <?php
}, 1);

/* ---------- live header chrome patch ----------
 * The visible header/footer on zoujj.com is rendered by the Elementor-site
 * chrome (`.zjr-hdr`), not by the .zjhdr markup above. This keeps that chrome
 * in sync with the single account control: one "Sign Up / Login" dropdown
 * (Sign Up + Login), the same label on the mobile CTA, and both destinations
 * in the mobile menu. It only acts while the chrome still shows the old pair
 * of buttons, so it disables itself once the chrome source is updated.
 * Delete this block if the chrome is edited at its source instead.
 */
add_action('wp_footer', function () {
    ?>
    <style>
      .zj-acct{position:relative}
      .zj-acct__btn{display:inline-flex;align-items:center;gap:8px;padding:11px 22px;border-radius:999px;
        font-family:inherit;font-size:14px;font-weight:600;line-height:1.2;cursor:pointer;
        background:#440D10;color:#fff;border:1.5px solid #440D10;white-space:nowrap}
      .zj-acct__btn:hover{background:#5a1518;border-color:#5a1518}
      .zj-acct__btn::after{content:"";width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;
        border-top:5px solid currentColor;opacity:.85}
      .zj-acct__menu{display:none;position:absolute;right:0;top:calc(100% + 8px);min-width:190px;padding:6px;
        background:#fff;border:1px solid #e9e2e0;border-radius:12px;box-shadow:0 14px 30px rgba(68,13,16,.16);z-index:99995}
      .zj-acct.open .zj-acct__menu{display:block}
      .zj-acct__menu a{display:block;padding:10px 12px;border-radius:8px;font-size:14px;font-weight:600;
        color:#440D10;text-decoration:none}
      .zj-acct__menu a:hover{background:#faf2f4;color:#C89546}
    </style>
    <script>
    (function () {
      function apply() {
        var hdr = document.querySelector('.zjr-hdr');
        if (!hdr) return;

        var ctas = hdr.querySelector('.zjr-ctas');
        if (ctas && !ctas.querySelector('.zj-acct') && ctas.querySelectorAll('a.zjr-btn').length === 2) {
          ctas.innerHTML =
            '<div class="zj-acct">' +
              '<button type="button" class="zj-acct__btn" aria-haspopup="true" aria-expanded="false">Sign Up / Login</button>' +
              '<div class="zj-acct__menu">' +
                '<a href="https://app.zoujj.com/signup">Sign Up</a>' +
                '<a href="https://app.zoujj.com/login">Login</a>' +
              '</div>' +
            '</div>';
        }

        var acct = hdr.querySelector('.zj-acct');
        if (acct && !acct.dataset.zjBound) {
          acct.dataset.zjBound = '1';
          var btn = acct.querySelector('.zj-acct__btn');
          var close = function () { acct.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = acct.classList.toggle('open');
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          });
          document.addEventListener('click', function (e) { if (!acct.contains(e.target)) close(); });
          document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
        }

        var mobCta = hdr.querySelector('.zjr-mob-cta');
        if (mobCta && mobCta.textContent.trim() !== 'Sign Up / Login') mobCta.textContent = 'Sign Up / Login';

        var mob = document.getElementById('zjrMob');
        if (mob && !mob.dataset.zjAcct) {
          mob.dataset.zjAcct = '1';
          [['Sign Up', 'https://app.zoujj.com/signup'], ['Login', 'https://app.zoujj.com/login']]
            .forEach(function (pair) {
              var a = document.createElement('a');
              a.href = pair[1];
              a.textContent = pair[0];
              mob.appendChild(a);
            });
        }
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
      else apply();
    })();
    </script>
    <?php
}, 6);

add_action('wp_footer', function () {
  if (!is_front_page()) return;
  echo '<a class="zj-float-cta" href="https://app.zoujj.com/signup">Sign Up / Login</a>';
}, 4);

/* ---------- footer ---------- */
add_action('wp_footer', function () {
    ?>
    <footer class="zjftr">
      <div class="zjftr__top">
        <div class="zjftr__brand">
          <img src="/wp-content/uploads/2026/07/Zoujj-Logo.png" alt="Zoujj">
          <p>Where Hearts Find Their Perfect Match — trusted matrimonial &amp; matchmaking, Lahore.</p>
        </div>
        <div><h4>Quick Links</h4><ul>
          <li><a href="/">Home</a></li>
          <li><a href="/home-visit/">Book a Home Visit</a></li>
          <li><a href="/consultation/">Consultation (Coming Soon)</a></li>
          <li><a href="https://app.zoujj.com/packages">Packages</a></li>
        </ul></div>
        <div><h4>Company</h4><ul>
          <li><a href="/about/">About Us</a></li>
          <li><a href="/profile/">Profile</a></li>
          <li><a href="/contact/">Contact Us</a></li>
        </ul></div>
        <div><h4>Get In Touch</h4><ul>
          <li>Lahore, Punjab, Pakistan</li>
          <li><a href="tel:+923334685684">+(92)-333-468-568-4</a></li>
          <li><a href="mailto:contact@zoujj.com">Contact@zoujj.com</a></li>
        </ul></div>
        <div><h4>Location</h4><div class="zjftr__map">
          <iframe src="https://maps.google.com/maps?q=Lahore,Punjab,Pakistan&z=11&output=embed" loading="lazy" title="Zoujj location"></iframe>
        </div></div>
      </div>
      <div class="zjftr__bar">
        Copyright © 2026 Zoujj. All Rights Reserved.
        &nbsp;·&nbsp;<a href="/terms-and-conditions/">Terms And Conditions</a>·<a href="/privacy-policy/">Privacy Policy</a>
      </div>
    </footer>
    <?php
}, 5);

/* ---------- popup ---------- */
add_action('wp_footer', function () {
    ?>
    <style>
    #zjpop .zj-card{max-width:640px;width:100%;margin:auto;background:#fff;border-radius:14px;position:relative;box-shadow:0 20px 60px rgba(0,0,0,.35);max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain}
    #zjpop .zj-x{position:absolute;top:10px;right:14px;background:none;border:none;font-size:26px;cursor:pointer;color:#999;line-height:1;z-index:2}
    #zjpop .zj-lbl{display:block;font-size:13px;font-weight:600;color:#555;margin-bottom:5px}
    #zjpop .zj-in{width:100%;padding:11px 13px;border:1px solid #ddd;border-radius:8px;font-size:14px;background:#fff;box-sizing:border-box;font-family:inherit}
    #zjpop .zj-in:focus{outline:none;border-color:#8c2440;box-shadow:0 0 0 2px rgba(140,36,64,.12)}
    #zjpop .zj-in.zj-bad{border-color:#d33;background:#fff6f6}
    #zjpop .zj-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
    #zjpop .zj-row1{margin-bottom:12px}
    #zjpop .zj-full{grid-column:1/-1}
    @media(max-width:520px){#zjpop .zj-row{grid-template-columns:1fr}}
    /* step indicator — 5 circles like the original Elementor form */
    #zjpop .zj-steps{display:flex;align-items:center;justify-content:center;margin:0 auto 20px;max-width:340px}
    #zjpop .zj-dot{width:34px;height:34px;border-radius:50%;border:2px solid #d8c4cb;background:#fff;color:#a98;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;flex:none;transition:all .25s}
    #zjpop .zj-dot.on{background:#8c2440;border-color:#8c2440;color:#fff}
    #zjpop .zj-dot.done{background:#e9d3da;border-color:#8c2440;color:#8c2440}
    #zjpop .zj-line{flex:1;height:2px;background:#e3d3d8;margin:0 6px}
    #zjpop .zj-err{color:#c00;font-size:13px;min-height:18px;margin:2px 0 8px;text-align:center}
    #zjpop .zj-nav{display:flex;gap:12px;margin-top:4px;padding-bottom:64px}
    #zjpop .zj-btn{flex:1;background:#8c2440;color:#fff;border:none;padding:13px;border-radius:8px;font-size:16px;font-weight:600;cursor:pointer}
    #zjpop .zj-btn:hover{background:#741d35}
    #zjpop .zj-btn.zj-ghost{flex:0 0 110px;background:#fff;color:#8c2440;border:1.5px solid #8c2440}
    #zjpop .zj-btn.zj-ghost:hover{background:#faf2f4}
    #zjpop .zj-note{font-size:12px;color:#888;text-align:center;margin-top:10px}
    #zjpop .zj-dob3{display:grid;grid-template-columns:1fr 1.25fr 1.15fr;gap:6px}
    #zjpop .zj-other{margin-top:6px}
    #zjpop .zj-btn{min-width:0}
    #zjpop .zj-photo-slot{margin-top:10px;padding-top:10px;border-top:1px dashed #e3cdd4}
    #zjpop .zj-photo-slot:first-of-type{border-top:none;margin-top:0;padding-top:0}
    #zjpop .zj-photo-slot .zj-sub{font-size:13px;font-weight:600;color:#8c2440}
    #zjpop .zj-hint{display:block;font-size:12px;color:#888;font-weight:400;margin-top:4px}
    #zjpop .zj-photo-box{border:2px dashed #8c2440;border-radius:12px;padding:16px;background:#faf2f4;margin-bottom:16px;text-align:center}
    #zjpop .zj-photo-box .zj-lbl{font-size:15px;color:#440D10;margin-bottom:8px}
    #zjpop .zj-photo-box input[type=file]{display:block;margin:8px auto;max-width:100%}
    #zjpop .zj-photo-status{font-size:13px;color:#555;min-height:18px;margin-top:6px}
    #zjpop .zj-photo-preview{display:none;max-width:160px;max-height:160px;object-fit:cover;border-radius:10px;margin:10px auto 0}
    #zj-thanks{display:none;position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45);align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
    #zj-thanks.on{display:flex}
    #zj-thanks .zj-thanks-card{background:#fff;border-radius:14px;max-width:420px;width:100%;padding:28px 24px 22px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.35)}
    #zj-thanks .zj-thanks-en{margin:0 0 8px;font-size:18px;font-weight:700;color:#440D10;line-height:1.4}
    #zj-thanks .zj-thanks-ur{margin:0 0 18px;font-size:16px;color:#555;line-height:1.6}
    #zj-thanks .zj-thanks-ok{background:#8c2440;color:#fff;border:none;padding:11px 28px;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer}
    #zj-thanks .zj-thanks-ok:hover{background:#741d35}
    </style>
    <div id="zjpop-overlay" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:2147482999"></div>
    <div id="zjpop" style="display:none;position:fixed;inset:0;z-index:2147483000;;overflow-y:auto;padding:16px 12px;box-sizing:border-box">
      <div class="zj-card">
        <button onclick="zjClose()" class="zj-x" aria-label="Close">&times;</button>
        <div style="padding:34px 26px 28px">
          <img src="/wp-content/uploads/2026/07/Zoujj-Logo.png" alt="Zoujj" style="max-width:130px;margin:0 auto 12px;display:block">
          <p style="color:#555;font-size:14px;line-height:1.6;margin:0 0 18px;text-align:center">
            Please fill in your details to let suitable matches view and connect with you.
          </p>
          <div class="zj-steps" id="zj-steps">
            <div class="zj-dot on">1</div><div class="zj-line"></div>
            <div class="zj-dot">2</div><div class="zj-line"></div>
            <div class="zj-dot">3</div><div class="zj-line"></div>
            <div class="zj-dot">4</div><div class="zj-line"></div>
            <div class="zj-dot">5</div>
          </div>
          <form id="zj-profile" onsubmit="return zjSubmit(this)" novalidate>

            <!-- STEP 1 — Personal details -->
            <div class="zj-pane" id="zj-pane-1">
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-relationship">Relationship *</label>
                  <select class="zj-in" id="zj-relationship" name="relationship" data-label="Relationship"></select></div>
                <div><label class="zj-lbl" for="zj-name">Name *</label>
                  <input class="zj-in" id="zj-name" autocapitalize="words" name="full_name" data-label="Name" maxlength="80" autocomplete="name"></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-gender">Gender *</label>
                  <select class="zj-in" id="zj-gender" name="gender" data-label="Gender">
                    <option value="">Select…</option><option>Bride (Female)</option><option>Groom (Male)</option>
                  </select></div>
                <div><label class="zj-lbl" for="zj-dob-d">Date of Birth *</label>
                  <div class="zj-dob3">
                    <select class="zj-in" id="zj-dob-d" aria-label="Day" onchange="zjDob()"></select>
                    <select class="zj-in" id="zj-dob-m" aria-label="Month" onchange="zjDob()"></select>
                    <select class="zj-in" id="zj-dob-y" aria-label="Year" onchange="zjDob()"></select>
                  </div>
                  <input type="hidden" id="zj-dob" name="dob" data-label="Date of Birth"></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-height">Height</label>
                  <select class="zj-in" id="zj-height" name="height" data-label="Height"></select></div>
                <div><label class="zj-lbl" for="zj-colour">Colour</label>
                  <select class="zj-in" id="zj-colour" name="colour" data-label="Colour"></select></div>
              </div>
              <div class="zj-row1"><label class="zj-lbl" for="zj-marital">Marital Status *</label>
                <select class="zj-in" id="zj-marital" name="marital_status" data-label="Marital Status" onchange="zjMarital()"></select></div>
              <div class="zj-row" id="zjf-children" style="display:none">
                <div id="zjf-cd-cell"><label class="zj-lbl" for="zj-children-details">Children Details *</label>
                  <select class="zj-in" id="zj-children-details" name="children_details" data-label="Children Details" onchange="zjChildren()"></select></div>
                <div id="zjf-cc-cell" style="display:none"><label class="zj-lbl" for="zj-children-count">Number of Children (بچوں کی تعداد) *</label>
                  <select class="zj-in" id="zj-children-count" name="children_count" data-label="Number of Children"></select></div>
              </div>
            </div>

            <!-- STEP 2 — Background & location -->
            <div class="zj-pane" id="zj-pane-2" style="display:none">
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-religion">Religion *</label>
                  <select class="zj-in" id="zj-religion" name="religion" data-label="Religion"></select></div>
                <div><label class="zj-lbl" for="zj-sect">Sect</label>
                  <select class="zj-in" id="zj-sect" name="sect" data-label="Sect"></select></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-education">Education *</label>
                  <select class="zj-in" id="zj-education" name="education" data-label="Education"></select></div>
                <div><label class="zj-lbl" for="zj-profession">Profession *</label>
                  <select class="zj-in" id="zj-profession" name="profession" data-label="Profession"></select></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-income">Monthly Income</label>
                  <select class="zj-in" id="zj-income" name="monthly_income" data-label="Monthly Income"></select></div>
                <div><label class="zj-lbl" for="zj-country">Country *</label>
                  <select class="zj-in" id="zj-country" name="country" data-label="Country" onchange="zjCountry()"></select></div>
              </div>
              <div class="zj-row" id="zjf-pak" style="display:none">
                <div class="zj-full"><label class="zj-lbl" for="zj-provinces">Provinces *</label>
                  <select class="zj-in" id="zj-provinces" name="provinces" data-label="Provinces" onchange="zjProvince()"></select></div>
              </div>
              <div class="zj-row" id="zjf-cities" style="display:none">
                <div><label class="zj-lbl" for="zj-hcity">Home City *</label>
                  <select class="zj-in" id="zj-hcity" name="home_city" data-label="Home City"><option value="">Select…</option></select></div>
                <div><label class="zj-lbl" for="zj-ccity">Current City</label>
                  <select class="zj-in" id="zj-ccity" name="current_city" data-label="Current City"><option value="">Select…</option></select>
                  <span class="zj-hint">Where you currently live/work</span></div>
              </div>
              <div class="zj-row" id="zjf-overseas" style="display:none">
                <div class="zj-full"><label class="zj-lbl" for="zj-ocountry">Overseas Countries *</label>
                  <select class="zj-in" id="zj-ocountry" name="overseas_countries" data-label="Overseas Countries"></select></div>
              </div>
              <div class="zj-row1"><label class="zj-lbl" for="zj-location">Location *</label>
                <input class="zj-in" id="zj-location" autocapitalize="words" name="location" data-label="Location" maxlength="60" placeholder="e.g., Bahria Town, Samanabad"></div>
            </div>

            <!-- STEP 3 — Family & home -->
            <div class="zj-pane" id="zj-pane-3" style="display:none">
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-house">House</label>
                  <select class="zj-in" id="zj-house" name="house" data-label="House"></select></div>
                <div><label class="zj-lbl" for="zj-hsize">House Size</label>
                  <select class="zj-in" id="zj-hsize" name="house_size" data-label="House Size" onchange="zjHouseSize()"></select></div>
              </div>
              <div class="zj-row1" id="zjf-hsize-other" style="display:none">
                <label class="zj-lbl" for="zj-hsize-custom">Enter house size *</label>
                <input class="zj-in" id="zj-hsize-custom" autocapitalize="words" name="house_size_custom" data-label="House Size" maxlength="40" placeholder="e.g. 2, 2.5 or 4 marla">
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-focc">Father Occupation</label>
                  <input class="zj-in" id="zj-focc" autocapitalize="words" name="father_occupation" data-label="Father Occupation" maxlength="60"></div>
                <div><label class="zj-lbl" for="zj-mocc">Mother Occupation</label>
                  <input class="zj-in" id="zj-mocc" autocapitalize="words" name="mother_occupation" data-label="Mother Occupation" maxlength="60"></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-fcity">Father Birth City *</label>
                  <select class="zj-in" id="zj-fcity" name="father_birth_city" data-label="Father Birth City"><option value="">Select…</option></select></div>
                <div><label class="zj-lbl" for="zj-mcity">Mother Birth City *</label>
                  <select class="zj-in" id="zj-mcity" name="mother_birth_city" data-label="Mother Birth City"><option value="">Select…</option></select></div>
              </div>
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-brothers">Brother's</label>
                  <select class="zj-in" id="zj-brothers" name="brothers" data-label="Brother's" onchange="zjSiblings()"></select></div>
                <div><label class="zj-lbl" for="zj-sisters">Sister's</label>
                  <select class="zj-in" id="zj-sisters" name="sisters" data-label="Sister's" onchange="zjSiblings()"></select></div>
              </div>
              <div class="zj-row" id="zjf-married" style="display:none">
                <div id="zjf-bmarr" style="display:none"><label class="zj-lbl" for="zj-brothers-married">Brothers married *</label>
                  <select class="zj-in" id="zj-brothers-married" name="brothers_married" data-label="Brothers married"></select></div>
                <div id="zjf-smarr" style="display:none"><label class="zj-lbl" for="zj-sisters-married">Sisters married *</label>
                  <select class="zj-in" id="zj-sisters-married" name="sisters_married" data-label="Sisters married"></select></div>
              </div>
            </div>

            <!-- STEP 4 — Contact & details -->
            <div class="zj-pane" id="zj-pane-4" style="display:none">
              <div class="zj-row">
                <div><label class="zj-lbl" for="zj-phone">WhatsApp / Number *</label>
                  <input class="zj-in" type="tel" id="zj-phone" name="phone" data-label="WhatsApp / Number" maxlength="20" placeholder="03001234567" autocomplete="tel"></div>
                <div><label class="zj-lbl" for="zj-email">Email *</label>
                  <input class="zj-in" type="email" id="zj-email" name="email" data-label="Email" maxlength="254" placeholder="you@example.com" autocomplete="email"><small>Use the email address of the person who will manage this profile.</small></div>
              </div>
              <div class="zj-row">
                <div id="zjf-dis-cell"><label class="zj-lbl" for="zj-disability">Disability / Health Issues (if any)</label>
                  <select class="zj-in" id="zj-disability" name="disability" data-label="Disability / Health Issues (if any)" onchange="zjDisability()">
                    <option value="">Select…</option><option>Yes</option><option>No</option>
                  </select></div>
                <div id="zjf-define" style="display:none"><label class="zj-lbl" for="zj-define">Define Disability / Health Issue *</label>
                  <input class="zj-in" id="zj-define" autocapitalize="words" name="define_disability" data-label="Define Disability / Health Issue" maxlength="200"></div>
              </div>
            </div>

            <!-- STEP 5 — Photo, privacy & comments -->
            <div class="zj-pane" id="zj-pane-5" style="display:none">
              <div class="zj-photo-box">
                <label class="zj-lbl" for="zj-photo">Upload Photos (up to 3) / تصاویر اپ لوڈ کریں</label>
                <div class="zj-photo-slot"><div class="zj-sub">Photo 1</div>
                  <input type="file" id="zj-photo" name="photo" accept="image/jpeg,image/png,image/webp" onchange="zjPhotoChange(1)">
                  <div class="zj-photo-status" id="zj-photo-status"></div>
                  <img class="zj-photo-preview" id="zj-photo-preview" alt="Photo 1 preview">
                  <input type="hidden" id="zj-photo-url" name="photo_url" data-label="Photo 1"></div>
                <div class="zj-photo-slot"><div class="zj-sub">Photo 2 (optional)</div>
                  <input type="file" id="zj-photo-2" name="photo_2" accept="image/jpeg,image/png,image/webp" onchange="zjPhotoChange(2)">
                  <div class="zj-photo-status" id="zj-photo-status-2"></div>
                  <img class="zj-photo-preview" id="zj-photo-preview-2" alt="Photo 2 preview">
                  <input type="hidden" id="zj-photo-url-2" name="photo_url_2" data-label="Photo 2"></div>
                <div class="zj-photo-slot"><div class="zj-sub">Photo 3 (optional)</div>
                  <input type="file" id="zj-photo-3" name="photo_3" accept="image/jpeg,image/png,image/webp" onchange="zjPhotoChange(3)">
                  <div class="zj-photo-status" id="zj-photo-status-3"></div>
                  <img class="zj-photo-preview" id="zj-photo-preview-3" alt="Photo 3 preview">
                  <input type="hidden" id="zj-photo-url-3" name="photo_url_3" data-label="Photo 3"></div>
              </div>
              <div class="zj-row1"><label class="zj-lbl" for="zj-privacy">Photo Privacy</label>
                <select class="zj-in" id="zj-privacy" name="photo_privacy" data-label="Photo Privacy"></select></div>
              <div class="zj-row1"><label class="zj-lbl" for="zj-comments">Comments / Any other details</label>
                <textarea class="zj-in" id="zj-comments" name="comments" data-label="Comments" maxlength="1000" placeholder="Anything else you'd like to add that is not in the form" style="min-height:110px;resize:vertical"></textarea></div>
            </div>

            <div style="position:absolute;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden" aria-hidden="true"><label>Website<input type="text" id="zj-hp" name="website" tabindex="-1" autocomplete="off"></label></div>
            <div class="zj-err" id="zj-err"></div>
            <div class="zj-nav">
              <button type="button" class="zj-btn zj-ghost" id="zj-back" onclick="zjBack()" style="display:none">Back</button>
              <button type="button" class="zj-btn" id="zj-next" onclick="zjNext()">Next</button>
              <button type="submit" class="zj-btn" id="zj-send" style="display:none">Submit Profile</button>
            </div>
            <div class="zj-note">Submitting saves your details with the Zoujj team and prepares your app profile. Sign in with the same email to review it.</div>
          </form>
        </div>
      </div>
    </div>
    <div id="zj-thanks" role="dialog" aria-live="polite" aria-label="Registration successful" aria-modal="true">
      <div class="zj-thanks-card">
        <span aria-hidden="true" style="display:inline-grid;place-items:center;width:62px;height:62px;border-radius:50%;background:#edf4ee;color:#36653d;font-size:34px;margin-bottom:15px">✓</span>
        <h2 class="zj-thanks-en">Registration successful</h2>
        <p class="zj-thanks-ur" lang="ur" dir="rtl">رجسٹریشن کامیاب ہو گئی ہے</p>
        <p>Your profile details have been saved. Sign in to Zoujj with the email you entered to view your profile.</p>
        <p lang="ur" dir="rtl">آپ کے پروفائل کی تفصیلات محفوظ ہو گئی ہیں۔ اپنا پروفائل دیکھنے کے لیے اسی ای میل سے لاگ اِن کریں جو آپ نے فارم میں درج کی تھی۔</p>
        <a id="zj-app-login" class="zj-thanks-ok" style="display:block;text-decoration:none;margin:16px 0" href="https://app.zoujj.com/login?next=%2Flounge%2Fwebsite-registration">Continue to login page · لاگ اِن کریں</a>
        <a style="color:#440d10" href="/">Back to homepage · ہوم پیج پر واپس جائیں</a>
      </div>
    </div>
    <script>
    var zjRequestId=crypto.randomUUID();
    var ZJ_EVENT=(function(){try{var e=(new URLSearchParams(location.search).get('event')||'').trim().toLowerCase();return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e)&&e.length<=80?e:''}catch(err){return ''}})();
    var ZJ_SAVE=<?php echo wp_json_encode(['url' => admin_url('admin-ajax.php'), 'nonce' => wp_create_nonce('zj_save_submission')]); ?>;
    var ZJ_OPTS={"RELATIONSHIPS":["Myself","My Son","My Daughter","My Brother","My Sister","My Friend","My Relative"],"MARITAL":["Never Married / Single (غیر شادی شدہ)","Divorced (طلاق یافتہ)","Widowed (بیوہ / رنڈوا)","Separated (علیحدہ / تفریق)","Others"],"CHILDREN_DETAILS":["No Children (کوئی بچہ نہیں)","Has Children - Living Together (بچے ہیں اور ساتھ رہتے ہیں)","Has Children - Not Living Together (بچے ہیں لیکن ساتھ نہیں رہتے)"],"CHILDREN_COUNTS":["1","2","3","4","5","6","7","8","9","10"],"HEIGHTS":["4'0\"","4'1\"","4'2\"","4'3\"","4'4\"","4'5\"","4'6\"","4'7\"","4'8\"","4'9\"","4'10\"","4'11\"","5'0\"","5'1\"","5'2\"","5'3\"","5'4\"","5'5\"","5'6\"","5'7\"","5'8\"","5'9\"","5'10\"","5'11\"","6'0\"","6'1\"","6'2\"","6'3\"","6'4\"","6'5\"","6'6\"","6'7\"","6'8\"","6'9\"","6'10\"","6'11\"","7'0\""],"COMPLEXIONS":["Fair / گورا","Wheatish / گندمی","Dusk / سانولا","Dark / گہرا"],"RELIGIONS":["Islam","Christianity","Hinduism","Sikhism","Judaism","Buddhism","No religion"],"SECTS":["Sunni - Barelvi (سنی - بریلوی)","Sunni - Deobandi (سنی - دیوبندی)","Sunni - Ahl-e-Hadith (سنی - اہل الحدیث)","Shia (اہل التشيع / شیعہ)","Other"],"EDUCATION":["Matric or below","High School / Intermediate","Bachelors","Masters","Doctorate / Ph.D.","Medical Sciences","Law (LL.B/LL.M)","Chartered Accountant (CA/ACCA)","Islamic / Aalimah Studies","Technical Diploma","Other"],"PROFESSIONS":["Banker / Finance Professional","Doctor / Healthcare Professional","Engineer","IT & Software Professional","Educator / Teacher / Academician","Legal Professional / Lawyer","Business Executive / Manager","Business Owner / Entrepreneur","Armed Forces / Law Enforcement","Government Civil Services","Media & Creative Professional","Aviation Professional","Real Estate & Construction","Freelancer / Digital Specialist","Call Center / BPO Professional","Student","Homemaker","Other"],"INCOMES":["Under Rs. 50,000","Rs. 50,000 – 100,000","Rs. 100,000 – 200,000","Rs. 200,000 – 500,000","Rs. 500,000 – 1,000,000","Over Rs. 1,000,000","Prefer not to say","Other"],"COUNTRY_SCOPES":["Pakistan","Overseas / International"],"PROVINCES":["Punjab","Sindh","Khyber Pakhtunkhwa","Balochistan","Gilgit Baltistan","Azad Jammu And Kashmir"],"PROVINCE_CITIES":{"Punjab":["Abdul Hakeem","Ahmadpur East","Ahmed Nager Chatha","Ali Pur","Arifwala","Attock","Bahawalnagar","Bahawalpur","Bhalwal","Bhakkar","Bhera","Burewala","Chakwal","Chawinda","Chichawatni","Chiniot","Chishtian","Chunian","Daska","Depalpur","Dera Ghazi Khan","Dina","Dinga","Dudhial","Faisalabad","Fateh Jang","Fort Abbas","Ghakhar Mandi","Gojra","Gujranwala","Gujrat","Hafizabad","Haroonabad","Hasan Abdal","Hasilpur","Haveli Lakha","Hujra Shah Muqeem","Isa Khel","Jalalpur Jattan","Jalalpur Pirwala","Jampur","Jaranwala","Jhang","Jhelum","Kabirwala","Kahror Pakka","Kallar Kahar","Kamalia","Kamoke","Kasur","Khanewal","Khanpur","Kharian","Khewra","Khushab","Kot Addu","Kot Radha Kishan","Lahore","Lalamusa","Layyah","Liaquatpur","Lodhran","Mailsi","Malakwal","Mandi Bahauddin","Mian Channu","Mianwali","Multan","Muridke","Murree","Muzaffargarh","Nankana Sahib","Narowal","Noorpur Thal","Okara","Pakpattan","Pasrur","Pattoki","Phalia","Pindi Bhattian","Pindi Gheb","Rabwah (Chenab Nagar)","Rahim Yar Khan","Raiwind","Rajanpur","Rawalpindi","Renala Khurd","Sadiqabad","Sahiwal","Sambrial","Samundri","Sangla Hill","Sargodha","Shahkot","Shakargarh","Sheikhupura","Shorkot","Shujabad","Sialkot","Sohawa","Talagang","Tandlianwala","Taunsa Sharif","Taxila","Toba Tek Singh","Vehari","Wah Cantt","Wazirabad","Yazman","Zafarwal"],"Sindh":["Badah","Badin","Bakrani","Bandhi","Berani","Bhan Syedabad","Bulri Shah Karim","Chachro","Chamber","Chhor","Choondiko","Dadu","Daharki","Daur","Digri","Diplo","Dokri","Faiz Ganj","Gambat","Garhi Khairo","Garhi Yasin","Ghotki","Ghauspur","Golarchi (Shaheed Fazal Rahu)","Hala","Hyderabad","Islamkot","Jacobabad","Jam Nawaz Ali","Jamshoro","Jhudo","Johi","Kandiaro","Kandhkot","Kambar (Qambar)","Karachi","Kashmore","Khairpur","Khairpur Nathan Shah","Khipro","Kot Diji","Kotri","Kunri","Lakhi Ghulam Shah","Larkana","Madeji","Matiari","Matli","Mehar","Mehrabpur","Miandoat","Mirpur Bathoro","Mirpur Khas","Mirpur Mathelo","Mirwah Gorchani","Mithi","Moro","Nagarparkar","Nasirabad","Naudero","Naukot","Naushahro Feroze","Nawabshah (Shaheed Benazirabad)","Pano Akil","Pir Jo Goth","Pithoro","Rajo Khanani","Ranipur","Rato Dero","Rohri","Sakrand","Samaro","Sanghar","Sanjhoro","Sehwan Sharif","Setharja","Shahdadkot","Shahdadpur","Shahpur Chakar","Shah Bandar","Shikarpur","Sinjhoro","Sobhodero","Sujawal","Sukkur","Tangwani","Tando Adam","Tando Allahyar","Tando Bago","Tando Ghulam Ali","Tando Jam","Tando Muhammad Khan","Thari Mirwah","Thatta","Thul","Ubauro","Umerkot","Warah"],"Khyber Pakhtunkhwa":["Abbottabad","Akora Khattak","Alpuri","Amandi","Balakot","Bannu","Barikot","Batkhela","Battagram","Bisham","Chakdara","Charbagh","Charsadda","Cherat","Chitral","Dargai","Dasu","Dera Ismail Khan","Dir","Doaba","Drosh","Ghalanai","Hangu","Haripur","Havelian","Jehangira","Judba","Kalaya","Karak","Khwazakhela","Kohat","Kolai","Kulachi","Lakki Marwat","Landi Kotal","Mansehra","Mardan","Mingora","Miranshah","Naran","Nowshera","Oghi","Pabbi","Parachinar","Pattan","Peshawar (Provincial Capital)","Risalpur","Sadda","Saidu Sharif","Samarbagh","Swabi","Takht-i-Bahi","Tank","Thai","Timergara","Topi","Wana"],"Balochistan":["Awaran","Barkhan","Bela","Bhag","Buleda","Chaman","Chagai","Chator","Dera Bugti","Dera Murad Jamali","Dhana Sar","Duki","Gandawa","Gwadar","Harnai","Hub","Jiwani","Jhal Magsi","Kalat","Kharan","Khuzdar","Kohlu","Loralai","Mastung","Mach","Mao Trangi","Nushki","Nasirabad (Balochistan)","Ormara","Panjgur","Pishin","Pasni","Quetta (Provincial Capital)","Qila Abdullah","Qila Saifullah","Robat","Sibi","Sohbatpur","Surab","Turbat (Kech)","Tump","Usta Muhammad","Uthal","Washuk","Wadh","Ziarat","Zhob"],"Gilgit Baltistan":["Aliabad","Altit","Astor (Astore)","Babusar","Bagrot","Bunji","Chalt","Chilas","Chimikdas","Tangir","Danyore","Darel","Gahkuch","Eidgah","Gilgit (Capital)","Gulmit","Gupis","Haldi","Hassanabad","Hopper","Hushe","Ishkoman","Juglot","Karimabad","Khaplu","Kharmang","Sost","Minapin","Nagar Khas","Naltar","Passu","Phander","Shigar","Shimshal","Skardu","Sumayar","Tolti","Yasin"],"Azad Jammu And Kashmir":["Abbaspur","Afzalpur","Athmuqam","Bagh","Baloch","Barnala","Bhimber","Birpani","Charhoi","Chhatar","Chikar","Dadyal","Dhirkot","Dulaih Jattan","Fatehpur Thakiala (Nakyal)","Garhi Dupatta","Hajira","Hari Ghel","Hattian Bala","Haveli (Kahuta)","Islamgarh","Kel","Khawra","Khuiratta","Khurshidabad","Kotli","Leepa","Mang","Mangla","Mirpur","Mumtazabad","Muzaffarabad (Capital)","Naseerabad (Patika)","Pallandri (Palandri)","Rawalakot","Rera","Samahni","Sehnsa","Sharda","Tarar Khel","Thorar"]},"COUNTRIES":["افغانستانAfghanistan","البانیہAlbania","الجزائرAlgeria","انڈوراAndorra","انگولاAngola","انٹیگوا و باربوڈاAntigua and Barbuda","ارجنٹائنArgentina","آرمینیاArmenia","آسٹریلیاAustralia","آسٹریاAustria","آذربائیجانAzerbaijan","بہاماسBahamas","بحرینBahrain","بنگلہ دیشBangladesh","بارباڈوسBarbados","بیلاروسBelarus","بیلجیمBelgium","بیلیزBelize","بیننBenin","بھوٹانBhutan","بولیویاBolivia","بوسنیا و ہرزیگوویناBosnia and Herzegovina","بوٹسواناBotswana","برازیلBrazil","برونائیBrunei","بلغاریہBulgaria","برکینا فاسوBurkina Faso","برونڈیBurundi","کیبو ورڈےCabo Verde","کمبوڈیاCambodia","کیمرونCameroon","کینیڈاCanada","سینٹرل افریقن ریپبلکCentral African Republic","چاڈChad","چلیChile","چینChina","کولمبیاColombia","کوموروسComoros","کانگو (برازاویل)Congo (Congo-Brazzaville)","کانگو (کنشاسا)Democratic Republic of the Congo","کوسٹاریکاCosta Rica","کروشیاCroatia","کیوباCuba","سائپرس (قبرص)Cyprus","چیک جمہوریہCzech Republic (Czechia)","ڈنمارکDenmark","جبوتیDjibouti","ڈومینیکاDominica","ڈومینیکن ریپبلکDominican Republic","ایکواڈورEcuador","مصرEgypt","ایل سیلواڈورEl Salvador","ایکواٹوریل گنیEquatorial Guinea","اریٹیریاEritrea","ایسٹونیاEstonia","ایسواتینی (سوازی لینڈ)Eswatini","ایتھوپیاEthiopia","فیجیFiji","فن لینڈFinland","فرانسFrance","گیبونGabon","گمبیاGambia","جارجیاGeorgia","جرمنیGermany","گھاناGhana","یونانGreece","گریناڈاGrenada","گوئٹے مالاGuatemala","گنیGuinea","گنی بساؤGuinea-Bissau","گیاناGuyana","ہیٹیHaiti","ہونڈوراسHonduras","ہنگریHungary","آئس لینڈIceland","بھارتIndia","انڈونیشیاIndonesia","ایرانIran","عراقIraq","آئرلینڈIreland","اٹلیItaly","آئیوری کوسٹIvory Coast (Côte d'Ivoire)","جمیکاJamaica","جاپانJapan","اردنJordan","قازقستانKazakhstan","کینیاKenya","کیریباتیKiribati","کویتKuwait","کرغزستانKyrgyzstan","لاؤسLaos","لٹویاLatvia","لبنانیLebanon","لیسوتھوLesotho","لائبیریاLiberia","لیبیاLibya","لیختنشٹائنLiechtenstein","لیتھوانیاLithuania","لکسمبرگLuxembourg","مڈغاسکرMadagascar","ملاویMalawi","ملائیشیاMalaysia","مالدیپMaldives","مالیMali","مالٹاMalta","مارشل آئی لینڈزMarshall Islands","موریطانیہMauritania","ماریشسMauritius","میکسیکوMexico","میکرونیشیاMicronesia","مولڈوواMoldova","موناکوMonaco","منگولیاMongolia","مونٹی نیگروMontenegro","مراکشMorocco","موزمبیقMozambique","میانمار (برما)Myanmar (Burma)","نمیبیاNamibia","ناوروNauru","نیپالNepal","نیدرلینڈز (ہالینڈ)Netherlands","نیوزی لینڈNew Zealand","نکاراگواNicaragua","نائجرNiger","نائجیریاNigeria","شمالی کوریاNorth Korea","مقدونیہNorth Macedonia","ناروےNorway","عمانOman","پاکستانPakistan","پالاؤPalau","فلسطینPalestine","پاناماPanama","پاپوا نیو گنیPapua New Guinea","پیراگوئےParaguay","پیروPeru","فلپائنPhilippines","پولینڈPoland","پرتگالPortugal","قطرQatar","رومانیہRomania","روسRussia","روانڈاRwanda","سینٹ کٹس اینڈ نیوسSaint Kitts and Nevis","سینٹ لوشیاSaint Lucia","سینٹ ونسنٹ اینڈ گرینیڈائنزSaint Vincent and the Grenadines","ساموواSamoa","سان مارینوSan Marino","ساؤ ٹومے و پرنسپےSao Tome and Principe","سعودی عربSaudi Arabia","سینیگالSenegal","سربیاSerbia","سیشلزSeychelles","سیرالیونSierra Leone","سنگاپورSingapore","سلوواکیہSlovakia","سلووینیاSlovenia","سلیمان آئی لینڈزSolomon Islands","صومالیہSomalia","جنوبی افریقہSouth Africa","جنوبی کوریاSouth Korea","جنوبی سوڈانSouth Sudan","اسپینSpain","سری لنکاSri Lanka","سوڈانSudan","سورینامSuriname","سویڈنSweden","سوئٹزرلینڈSwitzerland","سوریا (شام)Syria","تائیوانTaiwan","تاجکستانTajikistan","تنزانیہTanzania","تھائی لینڈThailand","تیمور لیسٹےTimor-Leste","ٹوگوTogo","ٹونگاTonga","ٹرینیڈاڈ و ٹوباگوTrinidad and Tobago","تیونسTunisia","ترکیہTurkey","ترکمانستانTurkmenistan","تووالوTuvalu","یوگنڈاUganda","یوکرینUkraine","متحدہ عرب امارات (UAE)United Arab Emirates","برطانیہ (UK)United Kingdom","امریکہ (USA)United States of America","یوراگوئےUruguay","ازبکستانUzbekistan","وانواتوVanuatu","ویٹیکن سٹیVatican City","وینزویلاVenezuela","ویتنامVietnam","یمنYemen","زیمبیاZambia","زمبابوےZimbabwe"],"HOUSES":["Own","Rent","Flat"],"HOUSE_SIZES":["3 Marla","5 Marla","7 Marla","10 Marla","1 Kanal","2 Kanal or more","Other"],"SIBLING_COUNTS":["0","1","2","3","4","5","6"],"PHOTO_PRIVACY":["Visible to all members","Visible only after I accept a request","Blurred until I accept a request"]};
    var ZJ_STEP=1,ZJ_STEPS=5;
    function zjEl(i){return document.getElementById(i)}
    function zjFill(id,list){var s=zjEl(id);s.options.length=0;var p=document.createElement('option');p.value='';p.textContent='Select…';s.add(p);for(var i=0;i<list.length;i++){var o=document.createElement('option');o.value=list[i];o.textContent=list[i];s.add(o)}}
    /* conditionally-hidden check: ignores the step panes themselves (only one pane is visible at a time), so fields on other steps still count */
    function zjHidden(el){while(el&&el.id!=='zj-profile'){if(el.classList&&el.classList.contains('zj-pane'))return false;if(el.style&&el.style.display==='none')return true;el=el.parentNode}return false}
    function zjVal(id){var e=zjEl(id);return e?e.value.trim():''}
    /* --- conditional logic (mirrors the original Elementor form) --- */
    function zjMarital(){
      var m=zjVal('zj-marital'),show=m!==''&&m.indexOf('Never Married')!==0&&!/^others?$/i.test(m.trim());
      zjEl('zjf-children').style.display=show?'':'none';
      if(!show){zjEl('zj-children-details').value='';zjEl('zj-children-count').value='';zjEl('zjf-cc-cell').style.display='none';zjEl('zjf-cd-cell').className='zj-full'}
      zjChildren();
    }
    function zjChildren(){
      var kids=zjVal('zj-children-details').indexOf('Has Children')===0;
      var vis=zjEl('zjf-children').style.display!=='none';
      zjEl('zjf-cc-cell').style.display=(vis&&kids)?'':'none';
      zjEl('zjf-cd-cell').className=(vis&&kids)?'':'zj-full';
      if(!kids)zjEl('zj-children-count').value='';
    }
    function zjFillCities(sel,list){
      var keep=sel.value,i;
      sel.options.length=1;
      for(i=0;i<list.length;i++){var o=document.createElement('option');o.value=list[i];o.textContent=list[i];sel.add(o)}
      if(keep){for(i=0;i<sel.options.length;i++){if(sel.options[i].value===keep){sel.value=keep;break}}}
    }
    function zjAllCities(){
      var out=[],seen={},p,i,c,list;
      for(p in ZJ_OPTS.PROVINCE_CITIES){if(!ZJ_OPTS.PROVINCE_CITIES.hasOwnProperty(p))continue;
        list=ZJ_OPTS.PROVINCE_CITIES[p]||[];
        for(i=0;i<list.length;i++){c=list[i];if(!seen[c]){seen[c]=1;out.push(c)}}}
      out.sort();
      return out;
    }
    function zjCountry(){
      var c=zjVal('zj-country'),pak=(c==='Pakistan');
      zjEl('zjf-pak').style.display=pak?'':'none';
      zjEl('zjf-cities').style.display=pak?'':'none';
      zjEl('zjf-overseas').style.display=(c.indexOf('Overseas')===0)?'':'none';
      if(!pak){zjEl('zj-provinces').value='';zjEl('zj-hcity').options.length=1;zjEl('zj-hcity').value='';zjEl('zj-ccity').value=''}
      if(c.indexOf('Overseas')!==0)zjEl('zj-ocountry').value='';
    }
    function zjProvince(){
      var p=zjVal('zj-provinces');
      zjFillCities(zjEl('zj-hcity'),ZJ_OPTS.PROVINCE_CITIES[p]||[]);
    }
    function zjHouseSize(){
      var other=zjVal('zj-hsize')==='Other';
      zjEl('zjf-hsize-other').style.display=other?'':'none';
      if(!other)zjEl('zj-hsize-custom').value='';
    }
    function zjFillRange(id,max){
      var s=zjEl(id),keep=s.value,i;
      s.options.length=0;
      var p=document.createElement('option');p.value='';p.textContent='Select…';s.add(p);
      for(i=0;i<=max;i++){var o=document.createElement('option');o.value=String(i);o.textContent=String(i);s.add(o)}
      if(keep!==''&&+keep<=max)s.value=keep;else s.value='';
    }
    function zjSiblings(){
      var b=zjVal('zj-brothers'),s=zjVal('zj-sisters');
      var bN=b===''?-1:parseInt(b,10),sN=s===''?-1:parseInt(s,10);
      var showB=bN>0,showS=sN>0;
      zjEl('zjf-bmarr').style.display=showB?'':'none';
      zjEl('zjf-smarr').style.display=showS?'':'none';
      zjEl('zjf-married').style.display=(showB||showS)?'':'none';
      if(showB)zjFillRange('zj-brothers-married',bN);else zjEl('zj-brothers-married').value='';
      if(showS)zjFillRange('zj-sisters-married',sN);else zjEl('zj-sisters-married').value='';
    }
    function zjPhotoExempt(){
      var profession=zjVal('zj-profession');
      if(zjIsOther(profession))profession=zjVal('zj-profession-other');
      return ['Armed Forces / Law Enforcement','Aviation Professional'].includes(profession);
    }
    function zjPhotoPolicy(){
      var exempt=zjPhotoExempt();
      zjEl('zj-photo').closest('.zj-photo-box').style.display=exempt?'none':'';
      zjEl('zj-privacy').parentElement.style.display=exempt?'none':'';
      zjEl('zj-privacy').disabled=exempt;
      if(exempt)zjEl('zj-privacy').value='';
      ['','-2','-3'].forEach(function(suffix){
        var input=zjEl('zj-photo'+suffix);input.disabled=exempt;
        if(exempt){input.value='';zjPhotoPreview(suffix);}
      });
    }
    function zjPhotoPreview(suffix){
      var input=zjEl('zj-photo'+suffix),preview=zjEl('zj-photo-preview'+suffix),status=zjEl('zj-photo-status'+suffix);
      if(preview.src.startsWith('blob:'))URL.revokeObjectURL(preview.src);
      preview.removeAttribute('src');preview.style.display='none';status.textContent='';
      if(!input.files.length || zjPhotoExempt())return;
      var file=input.files[0];
      if(file.size>5242880 || !['image/jpeg','image/png','image/webp'].includes(file.type)){
        input.value='';status.textContent='Choose a JPG, PNG or WebP photo up to 5 MB.';return;
      }
      preview.src=URL.createObjectURL(file);preview.style.display='block';status.textContent='Ready to submit.';
    }
    function zjPhotoChange(n){zjPhotoPreview(n===1?'':'-'+n)}
    zjEl('zj-profession').addEventListener('change',zjPhotoPolicy);
    zjEl('zj-profile').addEventListener('input',function(e){if(e.target.id==='zj-profession-other')zjPhotoPolicy()});
    function zjDisability(){
      var yes=zjVal('zj-disability')==='Yes';
      zjEl('zjf-define').style.display=yes?'':'none';
      zjEl('zjf-dis-cell').className=yes?'':'zj-full';
      if(!yes)zjEl('zj-define').value='';
    }
    /* --- client batch 3 helpers --- */
    var ZJ_OTHER=[['zj-marital','Marital Status',1],['zj-sect','Sect',0],['zj-profession','Profession',1],['zj-education','Education',0],['zj-income','Monthly Income',0]];
    function zjIsOther(v){return /^others?$/i.test((v||'').trim())}
    function zjOtherInit(){
      ZJ_OTHER.forEach(function(o){
        var sel=zjEl(o[0]);if(!sel||zjEl(o[0]+'-other'))return;
        var w=document.createElement('div');w.className='zj-other';w.id='zjf-'+o[0].slice(3)+'-other';w.style.display='none';
        var i=document.createElement('input');i.className='zj-in';i.id=o[0]+'-other';i.maxLength=80;i.setAttribute('autocapitalize','words');
        i.setAttribute('data-label',o[1]+' (please specify)');i.placeholder='Please specify / وضاحت کریں';
        var l=document.createElement('label');l.className='zj-lbl';l.setAttribute('for',o[0]+'-other');l.textContent=o[1]+' (please specify)'+(o[2]?' *':'');
        w.appendChild(l);w.appendChild(i);sel.parentNode.appendChild(w);
        sel.addEventListener('change',function(){var on=zjIsOther(sel.value);w.style.display=on?'':'none';if(!on)i.value='';else i.focus()});
      });
    }
    var ZJ_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
    function zjDobInit(){
      var d=zjEl('zj-dob-d'),m=zjEl('zj-dob-m'),y=zjEl('zj-dob-y'),i,o,maxY=new Date().getFullYear()-18;
      function opt(s,v,t){o=document.createElement('option');o.value=v;o.textContent=t;s.add(o)}
      opt(d,'','Day');for(i=1;i<=31;i++)opt(d,(i<10?'0':'')+i,String(i));
      opt(m,'','Month');for(i=0;i<12;i++)opt(m,(i<9?'0':'')+(i+1),ZJ_MONTHS[i]);
      opt(y,'','Year');for(i=maxY;i>=1940;i--)opt(y,String(i),String(i));
    }
    function zjDob(){
      var d=zjVal('zj-dob-d'),m=zjVal('zj-dob-m'),y=zjVal('zj-dob-y'),h=zjEl('zj-dob');
      h.value='';if(!d||!m||!y)return;
      var dt=new Date(+y,+m-1,+d);
      if(dt.getMonth()!==+m-1){zjEl('zj-dob-d').classList.add('zj-bad');return}
      h.value=y+'-'+m+'-'+d;['zj-dob-d','zj-dob-m','zj-dob-y'].forEach(function(k){zjEl(k).classList.remove('zj-bad')});
    }
    function zjDobText(){var v=zjVal('zj-dob');if(!v)return '';var p=v.split('-');return (+p[2])+' '+ZJ_MONTHS[+p[1]-1]+' '+p[0]}
    var ZJ_CAP=['zj-name','zj-location','zj-focc','zj-mocc','zj-define','zj-hsize-custom','zj-marital-other','zj-sect-other','zj-profession-other','zj-income-other'];
    function zjCap(e){if(!e||!e.value)return;var v=e.value.replace(/(^|[\s\-\/(.,])([a-z])/g,function(a,p,c){return p+c.toUpperCase()});if(v!==e.value)e.value=v}
    function zjCapAll(){ZJ_CAP.forEach(function(k){zjCap(zjEl(k))})}
    function zjBarInit(){
      var b=document.body,done=document.cookie.indexOf('zj_profile_done=1')!==-1,heroVis=false;
      function upd(){b.classList.toggle('zj-bar-off',done||heroVis)}
      var hero=document.querySelector('.elementor-element-6896636c');
      if(hero&&'IntersectionObserver' in window){new IntersectionObserver(function(en){heroVis=en[0].isIntersecting;upd()}).observe(hero)}
      window.zjBarDone=function(){done=true;upd()};
      upd();
    }
    /* --- populate selects from recovered option lists --- */
    (function(){
      zjFill('zj-relationship',ZJ_OPTS.RELATIONSHIPS);
      zjFill('zj-marital',ZJ_OPTS.MARITAL);
      zjFill('zj-children-details',ZJ_OPTS.CHILDREN_DETAILS);
      zjFill('zj-children-count',ZJ_OPTS.CHILDREN_COUNTS);
      zjFill('zj-height',ZJ_OPTS.HEIGHTS);
      zjFill('zj-colour',ZJ_OPTS.COMPLEXIONS);
      zjFill('zj-religion',ZJ_OPTS.RELIGIONS);
      zjFill('zj-sect',ZJ_OPTS.SECTS);
      zjFill('zj-education',ZJ_OPTS.EDUCATION);
      zjFill('zj-profession',ZJ_OPTS.PROFESSIONS);
      zjFill('zj-income',ZJ_OPTS.INCOMES);
      zjFill('zj-country',ZJ_OPTS.COUNTRY_SCOPES);
      zjFill('zj-provinces',ZJ_OPTS.PROVINCES);
      zjFill('zj-ocountry',ZJ_OPTS.COUNTRIES);
      zjFill('zj-house',ZJ_OPTS.HOUSES);
      zjFill('zj-hsize',ZJ_OPTS.HOUSE_SIZES);
      zjFill('zj-brothers',ZJ_OPTS.SIBLING_COUNTS);
      zjFill('zj-sisters',ZJ_OPTS.SIBLING_COUNTS);
      zjFill('zj-privacy',ZJ_OPTS.PHOTO_PRIVACY);
      zjFillCities(zjEl('zj-ccity'),zjAllCities());
      zjFillCities(zjEl('zj-fcity'),zjAllCities());
      zjFillCities(zjEl('zj-mcity'),zjAllCities());
      zjOtherInit();zjDobInit();try{zjBarInit()}catch(e){}
      zjEl('zj-profile').addEventListener('focusout',function(e){if(e.target&&ZJ_CAP.indexOf(e.target.id)!==-1)zjCap(e.target)});
      /* clear red highlight as soon as a field is filled */
      zjEl('zj-profile').addEventListener('input',function(e){
        if(e.target.classList&&e.target.classList.contains('zj-bad')&&e.target.value.trim())e.target.classList.remove('zj-bad');
      });
      /* re-evaluate a shown validation message when any answer changes (e.g. sibling count set to 0) */
      zjEl('zj-profile').addEventListener('change',function(){
        if(!zjEl('zj-err').textContent)return;
        var bad=zjEl('zj-pane-'+ZJ_STEP).querySelectorAll('.zj-bad');
        for(var i=0;i<bad.length;i++)bad[i].classList.remove('zj-bad');
        zjValid(ZJ_STEP);
      });
    })();
    /* --- steps --- */
    function zjShow(n){
      zjPhotoPolicy();
      ZJ_STEP=n;
      for(var i=1;i<=ZJ_STEPS;i++)zjEl('zj-pane-'+i).style.display=(i===n)?'':'none';
      var dots=document.querySelectorAll('#zj-steps .zj-dot');
      for(var j=0;j<dots.length;j++){dots[j].className='zj-dot'+(j+1===n?' on':(j+1<n?' done':''))}
      zjEl('zj-back').style.display=(n===1)?'none':'';
      zjEl('zj-next').style.display=(n===ZJ_STEPS)?'none':'';
      zjEl('zj-send').style.display=(n===ZJ_STEPS)?'':'none';
      zjEl('zj-err').textContent='';
      zjEl('zjpop').scrollTop=0;
    }
    function zjValid(n){
      var miss=[],err='';
      function req(id){var e=zjEl(id);if(!e||zjHidden(e))return;if(!e.value.trim()){e.classList.add('zj-bad');miss.push(e.getAttribute('data-label')||id)}}
      if(n===1){['zj-relationship','zj-marital','zj-marital-other','zj-children-details','zj-children-count','zj-name','zj-gender','zj-dob'].forEach(req);
        if(!zjVal('zj-dob'))['zj-dob-d','zj-dob-m','zj-dob-y'].forEach(function(k){if(!zjVal(k)||(zjVal('zj-dob-d')&&zjVal('zj-dob-m')&&zjVal('zj-dob-y')&&k==='zj-dob-d'))zjEl(k).classList.add('zj-bad')});
        if(!miss.length){var y=parseInt(zjVal('zj-dob').split('-')[0],10);
          if(isNaN(y)||y<1930||y>new Date().getFullYear()-18){zjEl('zj-dob-y').classList.add('zj-bad');err='Enter a valid date of birth. You must be 18 or older.'}}}
      if(n===2){['zj-religion','zj-education','zj-profession','zj-profession-other','zj-country','zj-provinces','zj-hcity','zj-ocountry','zj-location'].forEach(req)}
      if(n===3){['zj-fcity','zj-mcity','zj-hsize-custom','zj-brothers-married','zj-sisters-married'].forEach(req)}
      if(n===4){['zj-phone','zj-email','zj-define'].forEach(req);
        if(!miss.length){
          if(!/^\+?[0-9]{10,15}$/.test(zjVal('zj-phone').replace(/[\s-]/g,''))){zjEl('zj-phone').classList.add('zj-bad');err='WhatsApp / Number should be 10-15 digits, e.g. 03001234567.'}
          else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(zjVal('zj-email'))){zjEl('zj-email').classList.add('zj-bad');err='Enter a valid email address.'}}}
      if(!err && n===1 && zjVal('zj-dob')){var cutoff=new Date();cutoff.setFullYear(cutoff.getFullYear()-18);if(new Date(zjVal('zj-dob')+'T00:00:00')>cutoff)err='You must be 18 or older.'}
      if(!err && n===2 && !/^[a-zA-Z0-9\s\-\/,.()&'\u0600-\u06FF]{2,60}$/.test(zjVal('zj-location')))err='Enter an area or location of 2–60 characters.';
      if(!err && n===4 && !/^(03\d{9}|\+92\d{10}|\+\d{10,14})$/.test(zjVal('zj-phone').replace(/[\s-]/g,'')))err='Use a Pakistani mobile number or include the international + country code.';
      if(miss.length)err='Missing: '+miss.join(', ');
      zjEl('zj-err').textContent=err;
      return err==='';
    }
    function zjNext(){if(zjValid(ZJ_STEP))zjShow(ZJ_STEP+1)}
    function zjBack(){zjShow(ZJ_STEP-1)}
    /* --- open/close mechanics (unchanged) --- */
    function zjResetSend(){var b=zjEl('zj-send');if(b){b.textContent='Submit Profile';b.disabled=false}}
    function zjDismissThanks(){var t=zjEl('zj-thanks');if(t){t.classList.remove('on')}}
    function zjShowThanks(){var t=zjEl('zj-thanks');if(!t)return;t.classList.add('on')}
    function zjOpen(){zjResetSend();document.body.classList.add('zj-form-open');zjEl('zjpop').style.display='flex';zjEl('zjpop').style.flexDirection='column';zjEl('zjpop-overlay').style.display='block';document.body.style.overflow='hidden'}
    function zjClose(){zjEl('zjpop').style.display='none';zjEl('zjpop-overlay').style.display='none';document.body.style.overflow='';document.body.classList.remove('zj-form-open');sessionStorage.setItem('zj_dismissed','1')}
    /* --- submission (save + email) --- */
    function zjSubmit(f){
      for(var s=1;s<=ZJ_STEPS;s++){if(!zjValid(s)){zjShow(s);return false}}
      var L=['New Profile Request — zoujj.com'];
      zjCapAll();
      function line(lbl,id){var e=zjEl(id);if(e&&!zjHidden(e)&&e.value.trim()){var v=e.value.trim(),o=zjEl(id+'-other');if(o&&!zjHidden(o)&&o.value.trim())v+=' — '+o.value.trim();L.push(lbl+': '+v)}}
      line('Relationship','zj-relationship');line('Marital Status','zj-marital');
      line('Children Details','zj-children-details');line('Number of Children','zj-children-count');
      line('Name','zj-name');line('Gender','zj-gender');(function(){var t=zjDobText();if(t)L.push('Date of Birth: '+t)})();
      line('Height','zj-height');line('Colour','zj-colour');line('Religion','zj-religion');
      line('Sect','zj-sect');line('Education','zj-education');line('Profession','zj-profession');
      line('Monthly Income','zj-income');line('Country','zj-country');
      line('Overseas Countries','zj-ocountry');line('Province','zj-provinces');
      line('Home City','zj-hcity');line('Current City','zj-ccity');
      line('Location','zj-location');line('House','zj-house');
      (function(){var sel=zjVal('zj-hsize');if(!sel)return;if(sel==='Other'){var c=zjVal('zj-hsize-custom');if(c)L.push('House Size: '+c)}else L.push('House Size: '+sel)})();
      line('Father Occupation','zj-focc');line('Mother Occupation','zj-mocc');
      line('Father Birth City','zj-fcity');line('Mother Birth City','zj-mcity');
      line("Brother's",'zj-brothers');line("Sister's",'zj-sisters');
      line('Brothers married','zj-brothers-married');line('Sisters married','zj-sisters-married');
      line('WhatsApp / Number','zj-phone');line('Email','zj-email');
      line('Disability / Health Issues (if any)','zj-disability');line('Define Disability / Health Issue','zj-define');
      line('Photo 1','zj-photo-url');line('Photo 2','zj-photo-url-2');line('Photo 3','zj-photo-url-3');line('Photo Privacy','zj-privacy');line('Comments','zj-comments');
      var P=[];for(var q=1;q<L.length;q++){var k=L[q].indexOf(': ');if(k>0)P.push([L[q].slice(0,k),L[q].slice(k+2)])}
      var btn=zjEl('zj-send');if(btn){btn.disabled=true;btn.textContent='Sending…'}
      var finished=false;
      function finish(){
        if(finished)return;finished=true;zjRequestId=crypto.randomUUID();
        document.cookie='zj_profile_done=1;max-age=31536000;path=/';
        if(window.zjBarDone)window.zjBarDone();
        zjResetSend();
        zjClose();
        zjShowThanks();
      }
      /* save to the admin dashboard and email the report */
      try{
        var fd=new FormData();fd.append('action','zj_save_submission');fd.append('nonce',ZJ_SAVE.nonce);
        fd.append('hp',zjVal('zj-hp'));fd.append('fields',JSON.stringify(P));fd.append('request_id',zjRequestId);
        if(ZJ_EVENT)fd.append('event_slug',ZJ_EVENT);
        if(!zjPhotoExempt())['','-2','-3'].forEach(function(suffix,i){
          var file=zjEl('zj-photo'+suffix).files[0];if(file)fd.append('photo_'+(i+1),file);
        });
        fetch(ZJ_SAVE.url,{method:'POST',body:fd,credentials:'same-origin'})
          .then(function(r){return r.json()}).then(function(j){
            if(j.success && j.data.saved){finish();return}
            throw new Error(j.data && j.data.message || 'Please try again.');
          }).catch(function(e){zjResetSend();zjEl('zj-err').textContent=e.message;});
      }catch(e){zjResetSend();zjEl('zj-err').textContent='Please try again.'}
      return false;
    }
    zjEl('zjpop-overlay').addEventListener('click',zjClose);
    document.addEventListener('keydown',function(e){if(e.key==='Escape')zjClose()});
    document.addEventListener('click',function(e){var a=e.target.closest('a[href="#zj-profile"]');if(a){e.preventDefault();zjOpen()}});
    (function(){
      var zjUrl=new URLSearchParams(location.search);
      /* popup disabled: no zjopen auto-open */
    })();
    </script>
    <?php
}, 100);

/* ======================================================================
 * Profile submissions: stored in wp-admin + HTML report email (v1.4.0)
 * Replaces the separate "Zoujj Email Bridge" email. Submissions are saved
 * to the admin dashboard and emailed; WhatsApp no longer opens after submit.
 * ==================================================================== */
define('ZJ_SUB_FROM', 'Zoujj <contact@zoujj.com>');
function zj_sub_recipients() {
  $raw = get_option('zj_submission_recipients', 'contact@zoujj.com, hanzlahsfc@gmail.com');
  $out = array();
  foreach (preg_split('/[\s,;]+/', (string) $raw) as $e) {
    $e = sanitize_email($e);
    if ($e && is_email($e)) $out[] = $e;
  }
  return array_values(array_unique($out));
}

add_action('init', function () {
  register_post_type('zj_submission', array(
    'label' => 'Profile Submissions', 'public' => false, 'show_ui' => false, 'show_in_rest' => false,
    'exclude_from_search' => true, 'publicly_queryable' => false, 'query_var' => false, 'rewrite' => false,
    'supports' => array('title'), 'capability_type' => 'post', 'map_meta_cap' => true,
  ));
});

function zj_sub_date($p) {
  return wp_date('j M Y, g:i A', get_post_timestamp($p), new DateTimeZone('Asia/Karachi'));
}
function zj_sub_field($fields, $label) {
  foreach ((array) $fields as $f) { if (isset($f[0]) && $f[0] === $label) return $f[1]; }
  return '';
}

add_action('wp_ajax_zj_save_submission', 'zj_save_submission');
add_action('wp_ajax_nopriv_zj_save_submission', 'zj_save_submission');
function zj_save_submission() {
  if (!check_ajax_referer('zj_save_submission', 'nonce', false)) {
    wp_send_json_error(array('message' => 'bad_nonce'), 403);
  }
  // Honeypot: bots fill the hidden "website" field. Pretend success, store nothing.
  if (!empty($_POST['hp'])) wp_send_json_success(array('saved' => false));
  $request = sanitize_text_field(wp_unslash($_POST['request_id'] ?? ''));
  if (!wp_is_uuid($request, 4)) wp_send_json_error(['message'=>'Refresh the page before submitting.'],400);
  global $wpdb;
  $lock = 'zj_reg_' . $request;
  if (!$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 8)', $lock))) wp_send_json_error(['message'=>'Submission in progress. Please retry.'],409);
  register_shutdown_function(static function() use ($wpdb,$lock){ $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock)); });
  $existing = get_page_by_path('registration-'.$request, OBJECT, 'zj_submission');
  if ($existing && get_post_meta($existing->ID,'_zj_ready',true)) zj_registration_finish($existing->ID);
  // Simple per-IP rate limit: 5 submissions per 10 minutes.
  $ip = isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '';
  $rl = 'zj_rl_' . md5($ip);
  $n = (int) get_transient($rl);
  if ($n >= 5) wp_send_json_error(array('message' => 'rate_limited'), 429);
  set_transient($rl, $n + 1, 10 * MINUTE_IN_SECONDS);

  $raw = isset($_POST['fields']) ? json_decode(wp_unslash((string) $_POST['fields']), true) : null;
  if (!is_array($raw) || !$raw) wp_send_json_error(array('message' => 'no_fields'), 400);
  $fields = array();
  foreach (array_slice($raw, 0, 60) as $row) {
    if (!is_array($row) || count($row) < 2) continue;
    $l = sanitize_text_field(mb_substr((string) $row[0], 0, 80));
    $v = sanitize_textarea_field(mb_substr((string) $row[1], 0, 2000));
    if ($l !== '' && $v !== '') $fields[] = array($l, $v);
  }
  if (!$fields) wp_send_json_error(array('message' => 'no_fields'), 400);

  $fields = array_values(array_filter($fields, static function($f){return !preg_match('/^Photo(?: [1-3])?$/i',$f[0]);}));
  $by_label = array_column($fields,1,0);
  if(count($by_label)!==count($fields) || empty($by_label['Name']) || empty($by_label['Profession']) || !is_email($by_label['Email'] ?? ''))
    wp_send_json_error(['message'=>'Please check your name, profession and email.'],422);
  $profession = preg_replace('/^Others? — /i','',$by_label['Profession']);
  $exempt = zj_no_profile_photos($profession);
  if ($exempt && !empty($_FILES)) wp_send_json_error(['message'=>'Photo uploads are disabled for this profession.'],422);
  if ($exempt) $fields = array_values(array_filter($fields, static function($f){return $f[0]!=='Photo Privacy';}));
  $name=$by_label['Name'];
  $id = $existing ? $existing->ID : wp_insert_post(array(
    'post_type' => 'zj_submission', 'post_status' => 'private', 'post_name'=>'registration-'.$request,
    'post_title' => $name . ' — ' . wp_date('Y-m-d H:i', null, new DateTimeZone('Asia/Karachi')),
  ), true);
  if (is_wp_error($id) || !$id) wp_send_json_error(['message'=>'Could not save. Please try again.'],500);
  foreach ([1,2,3] as $slot) {
    if (!isset($_FILES['photo_'.$slot])) continue;
    $photo=zj_store_popup_photo($_FILES['photo_'.$slot]);
    $fields[]=['Photo '.$slot,$photo];
  }
  update_post_meta($id, '_zj_fields', $fields);
  $photos = array();
  foreach ($fields as $f) {
    update_post_meta($id, 'zj_f_' . sanitize_key(str_replace(array(' ', '/'), '_', $f[0])), $f[1]);
    if (preg_match('/^Photo( \d)?$/', $f[0])) { $u = esc_url_raw($f[1]); if ($u) $photos[] = $u; }
  }
  update_post_meta($id, '_zj_photos', $photos);
  update_post_meta($id, '_zj_ip_hash', md5($ip . wp_salt('nonce')));
  // Optional event attribution from ?event=<slug>; ignored unless it passes the slug check.
  $event_slug = (isset($_POST['event_slug']) && is_string($_POST['event_slug'])) ? zj_event_slug_clean(wp_unslash($_POST['event_slug'])) : '';
  if ($event_slug !== '') update_post_meta($id, '_zj_event_slug', $event_slug);

  update_post_meta($id,'_zj_ready',1);
  $mail = zj_sub_send_email($id);
  update_post_meta($id, '_zj_mail_ok', $mail ? 1 : 0);
  $applicant_mail = zj_sub_send_applicant_email($id);
  update_post_meta($id, '_zj_applicant_mail_ok', $applicant_mail ? 1 : 0);
  zj_registration_finish($id);
}

function zj_registration_sync($id) {
  if (get_post_meta($id,'_zj_app_saved',true)) return true;
  $fields=get_post_meta($id,'_zj_fields',true);
  if (!is_array($fields) || !get_post_meta($id,'_zj_ready',true)) return false;
  $secret=get_option('zj_registration_secret');
  if (!$secret) return false;
  $payload=['id'=>(int)$id,'fields'=>$fields];
  $event_slug=get_post_meta($id,'_zj_event_slug',true);
  if (is_string($event_slug) && zj_event_slug_valid($event_slug)) $payload['event_slug']=$event_slug;
  $r=wp_remote_post('https://app.zoujj.com/api/website-registration', [
    'timeout'=>15, 'redirection'=>0, 'headers'=>['Authorization'=>'Bearer '.$secret,'Content-Type'=>'application/json'],
    'body'=>wp_json_encode($payload)
  ]);
  if (!is_wp_error($r) && wp_remote_retrieve_response_code($r)===204) {
    update_post_meta($id,'_zj_app_saved',1);return true;
  }
  if (!wp_next_scheduled('zj_retry_registration',[(int)$id]))
    wp_schedule_single_event(time()+300,'zj_retry_registration',[(int)$id]);
  return false;
}
add_action('zj_retry_registration','zj_registration_sync');
function zj_registration_finish($id) {
  if (!zj_registration_sync($id)) wp_send_json_error(['message'=>'Your form is saved. The app is still receiving it. Please retry.'],503);
  wp_send_json_success(['saved'=>true]);
}

function zj_sub_report_html($id, $mode = 'admin') {
  $fields = (array) get_post_meta($id, '_zj_fields', true);
  $photos = (array) get_post_meta($id, '_zj_photos', true);
  $p = get_post($id);
  $date = $p ? zj_sub_date($p) : '';
  $h = '<div style="font-family:Arial,Helvetica,sans-serif;color:#2a1a1a;max-width:760px">';
  $h .= '<div style="border-bottom:3px solid #440D10;padding-bottom:10px;margin-bottom:14px">';
  $h .= '<div style="font-size:22px;font-weight:700;color:#440D10">New Profile Request — zoujj.com</div>';
  $h .= '<div style="font-size:13px;color:#666;margin-top:4px">Submitted ' . esc_html($date) . ' (Asia/Karachi) · #' . (int) $id . '</div></div>';
  if ($photos) {
    $h .= '<div style="margin:0 0 14px">';
    foreach ($photos as $u) {
      $h .= '<a href="' . esc_url($u) . '" target="_blank" style="display:inline-block;margin:0 8px 8px 0"><img src="' . esc_url($u) . '" alt="Photo" style="width:140px;height:140px;object-fit:cover;border-radius:8px;border:1px solid #e3d3d8"></a>';
    }
    $h .= '</div>';
  }
  $h .= '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">';
  $i = 0;
  foreach ($fields as $f) {
    if (!isset($f[0], $f[1])) continue;
    $val = $f[1];
    $cell = preg_match('#^https?://#', $val) ? '<a href="' . esc_url($val) . '" target="_blank">' . esc_html($val) . '</a>' : nl2br(esc_html($val));
    $bg = ($i++ % 2) ? '#ffffff' : '#faf6f5';
    $h .= '<tr style="background:' . $bg . '"><td style="padding:8px 10px;border:1px solid #eadfdc;width:34%;font-weight:600;color:#440D10;vertical-align:top">' . esc_html($f[0]) . '</td>';
    $h .= '<td dir="auto" style="padding:8px 10px;border:1px solid #eadfdc;vertical-align:top">' . $cell . '</td></tr>';
  }
  $h .= '</table>';
  if ($mode === 'email') {
    $h .= '<p style="font-size:13px;color:#666;margin-top:16px">View, print or save as PDF in WordPress: <a href="' . esc_url(admin_url('admin.php?page=zj-submissions&view=' . (int) $id)) . '">Profile Submissions #' . (int) $id . '</a></p>';
  }
  return $h . '</div>';
}

function zj_sub_email_parts($id) {
  $fields = (array) get_post_meta($id, '_zj_fields', true);
  $name = zj_sub_field($fields, 'Name');
  $headers = array('Content-Type: text/html; charset=UTF-8', 'From: ' . ZJ_SUB_FROM);
  $em = zj_sub_field($fields, 'Email');
  if ($em && is_email($em)) $headers[] = 'Reply-To: ' . sanitize_email($em);
  return array(
    'to' => zj_sub_recipients(),
    'subject' => 'New Profile Request — zoujj.com — ' . ($name !== '' ? $name : '(no name)'),
    'body' => '<!doctype html><html><body style="margin:0;padding:16px;background:#ffffff">' . zj_sub_report_html($id, 'email') . '</body></html>',
    'headers' => $headers,
  );
}

function zj_sub_send_email($id) {
  $m = zj_sub_email_parts($id);
  if (!$m['to']) return false;
  return (bool) wp_mail($m['to'], $m['subject'], $m['body'], $m['headers']);
}

// Confirmation to the applicant. Sent after the admin notification; failure
// never blocks the submission itself.
function zj_sub_send_applicant_email($id) {
  $fields = (array) get_post_meta($id, '_zj_fields', true);
  $email = zj_sub_field($fields, 'Email');
  if (!$email || !is_email($email)) return false;
  $name = zj_sub_field($fields, 'Name');
  $subject = 'We received your Zoujj profile';
  $body = '<p>Assalam o Alaikum ' . esc_html($name ?: '') . ',</p>'
    . '<p>Thank you for submitting your profile to Zoujj. Our team will review it and contact you on WhatsApp if anything is needed.</p>'
    . '<p>You can also create an account at <a href="https://app.zoujj.com/signup">app.zoujj.com/signup</a> to see your profile and matches.</p>'
    . '<p>Zoujj Team</p>';
  $headers = array('Content-Type: text/html; charset=UTF-8', 'From: ' . ZJ_SUB_FROM);
  return (bool) wp_mail($email, $subject, $body, $headers);
}

/* ---------- wp-admin: Profile Submissions (admins only) ---------- */
add_action('admin_menu', function () {
  add_menu_page('Profile Submissions', 'Profile Submissions', 'manage_options', 'zj-submissions', 'zj_submissions_page', 'dashicons-id-alt', 26);
});

function zj_submissions_page() {
  if (!current_user_can('manage_options')) wp_die('Not allowed');
  echo '<div class="wrap">';
  $view = isset($_GET['view']) ? absint($_GET['view']) : 0;
  if ($view) {
    $p = get_post($view);
    if (!$p || $p->post_type !== 'zj_submission') { echo '<h1>Not found</h1></div>'; return; }
    $print = wp_nonce_url(admin_url('admin-post.php?action=zj_sub_print&id=' . $view), 'zj_sub_print_' . $view);
    $del = wp_nonce_url(admin_url('admin-post.php?action=zj_sub_delete&id=' . $view), 'zj_sub_delete_' . $view);
    echo '<h1 class="wp-heading-inline">Profile Submission #' . (int) $view . '</h1> ';
    echo '<a class="page-title-action" href="' . esc_url($print) . '" target="_blank">Download PDF</a> ';
    echo '<a class="page-title-action" href="' . esc_url(wp_nonce_url(admin_url('admin-post.php?action=zj_sub_email_preview&id=' . $view), 'zj_sub_email_preview_' . $view)) . '" target="_blank">Preview email</a> ';
    echo '<a class="page-title-action" href="' . esc_url(admin_url('admin.php?page=zj-submissions')) . '">Back to list</a>';
    $mo = get_post_meta($view, '_zj_mail_ok', true);
    echo '<p style="color:#666">Email report: ' . ($mo === '' ? 'not sent' : ($mo ? 'sent' : '<strong style="color:#b32d2e">failed (host mail)</strong>')) . '</p>';
    echo '<div style="background:#fff;border:1px solid #dcdcde;padding:20px;margin-top:10px">' . zj_sub_report_html($view, 'admin') . '</div>';
    if (function_exists('zjv_sub_panel')) zjv_sub_panel($view);
    echo '<p style="margin-top:16px"><a href="' . esc_url($del) . '" style="color:#b32d2e" onclick="return confirm(\'Delete this submission permanently?\')">Delete submission</a></p></div>';
    return;
  }
  if (isset($_POST['zj_recipients']) && check_admin_referer('zj_sub_settings')) {
    update_option('zj_submission_recipients', sanitize_text_field(wp_unslash($_POST['zj_recipients'])));
    echo '<div class="notice notice-success"><p>Recipients saved.</p></div>';
  }
  if (!empty($_GET['deleted'])) echo '<div class="notice notice-success"><p>Submission deleted.</p></div>';
  $paged = max(1, isset($_GET['paged']) ? absint($_GET['paged']) : 1);
  $q = new WP_Query(array('post_type' => 'zj_submission', 'post_status' => 'any', 'posts_per_page' => 20, 'paged' => $paged, 'orderby' => 'date', 'order' => 'DESC'));
  echo '<h1>Profile Submissions</h1>';
  echo '<table class="widefat striped" style="margin-top:12px"><thead><tr><th>Date</th><th>Name</th><th>Relationship</th><th>Phone</th><th>City</th><th></th></tr></thead><tbody>';
  if (!$q->have_posts()) echo '<tr><td colspan="6">No submissions yet.</td></tr>';
  foreach ($q->posts as $p) {
    $f = (array) get_post_meta($p->ID, '_zj_fields', true);
    $city = zj_sub_field($f, 'Current City');
    if ($city === '') $city = zj_sub_field($f, 'Home City');
    if ($city === '') $city = zj_sub_field($f, 'Overseas Countries');
    $url = admin_url('admin.php?page=zj-submissions&view=' . $p->ID);
    echo '<tr><td>' . esc_html(zj_sub_date($p)) . '</td>';
    echo '<td><a href="' . esc_url($url) . '"><strong>' . esc_html(zj_sub_field($f, 'Name')) . '</strong></a></td>';
    echo '<td>' . esc_html(zj_sub_field($f, 'Relationship')) . '</td>';
    echo '<td>' . esc_html(zj_sub_field($f, 'WhatsApp / Number')) . '</td>';
    echo '<td>' . esc_html($city) . '</td>';
    echo '<td><a class="button button-small" href="' . esc_url($url) . '">View report</a></td></tr>';
  }
  echo '</tbody></table>';
  if ($q->max_num_pages > 1) {
    echo '<p>' . paginate_links(array('base' => add_query_arg('paged', '%#%'), 'format' => '', 'current' => $paged, 'total' => $q->max_num_pages)) . '</p>';
  }
  echo '<h2 style="margin-top:28px">Email recipients</h2><form method="post">';
  wp_nonce_field('zj_sub_settings');
  echo '<p><input type="text" name="zj_recipients" class="regular-text" style="width:460px" value="' . esc_attr(implode(', ', zj_sub_recipients())) . '"> ';
  echo '<button class="button">Save</button></p><p class="description">Comma-separated. From: ' . esc_html(ZJ_SUB_FROM) . '</p></form></div>';
}

add_action('admin_post_zj_sub_print', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !check_admin_referer('zj_sub_print_' . $id)) wp_die('Not allowed');
  $p = get_post($id);
  if (!$p || $p->post_type !== 'zj_submission') wp_die('Not found');
  $name = zj_sub_field((array) get_post_meta($id, '_zj_fields', true), 'Name');
  header('Content-Type: text/html; charset=UTF-8');
  echo '<!doctype html><html><head><meta charset="utf-8"><title>Zoujj Profile — ' . esc_html($name) . ' — #' . (int) $id . '</title>';
  echo '<style>body{margin:24px;background:#fff}@page{size:A4;margin:14mm}.zjp-bar{margin-bottom:16px}@media print{.zjp-bar{display:none}}</style></head><body>';
  echo '<div class="zjp-bar"><button onclick="window.print()" style="background:#440D10;color:#fff;border:0;padding:10px 18px;border-radius:6px;font-size:14px;cursor:pointer">Download PDF / Print</button> <span style="font:13px Arial;color:#666">Choose “Save as PDF” as the printer.</span></div>';
  echo zj_sub_report_html($id, 'print');
  echo '<script>setTimeout(function(){window.print()},500)</script></body></html>';
  exit;
});

add_action('admin_post_zj_sub_delete', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !check_admin_referer('zj_sub_delete_' . $id)) wp_die('Not allowed');
  $p = get_post($id);
  if ($p && $p->post_type === 'zj_submission') wp_delete_post($id, true);
  wp_safe_redirect(admin_url('admin.php?page=zj-submissions&deleted=1'));
  exit;
});

// Admin-only: show the email exactly as it would be sent, without sending it.
add_action('admin_post_zj_sub_email_preview', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !check_admin_referer('zj_sub_email_preview_' . $id)) wp_die('Not allowed');
  $m = zj_sub_email_parts($id);
  header('Content-Type: text/html; charset=UTF-8');
  echo '<!-- To: ' . esc_html(implode(', ', $m['to'])) . ' | Subject: ' . esc_html($m['subject']) . ' | Headers: ' . esc_html(implode(' | ', $m['headers'])) . ' -->' . "\n";
  echo $m['body'];
  exit;
});

/* ======================================================================
 * Regional Advisor Portal — Part 1 (v1.5.0)
 * Hidden, login-only page at /advisor-portal/ (virtual route, not a WP page:
 * never in menus, search, sitemaps). Tabs: Quick Start Guide + Advisor SOP &
 * Honorarium, SOP agreement logged per user (Asia/Karachi). Content is
 * editable in wp-admin > Profile Submissions > Advisor Portal.
 * Part 2 (assigned clients, verification form, voice recorder) is reserved.
 * ==================================================================== */
define('ZJP_SLUG', 'advisor-portal');
define('ZJP_ROLE', 'zoujj_advisor');

add_action('init', function () {
  if (!get_role(ZJP_ROLE)) add_role(ZJP_ROLE, 'Regional Advisor', array('read' => true));
}, 5);

function zjp_url($args = array()) { return add_query_arg($args, home_url('/' . ZJP_SLUG . '/')); }
function zjp_is_advisor($u = null) {
  $u = $u ? $u : wp_get_current_user();
  return $u && $u->exists() && in_array(ZJP_ROLE, (array) $u->roles, true) && !user_can($u, 'edit_posts');
}
function zjp_can($u = null) {
  $u = $u ? $u : wp_get_current_user();
  if (!$u || !$u->exists()) return false;
  return user_can($u, 'manage_options') || in_array(ZJP_ROLE, (array) $u->roles, true);
}
function zjp_is_request() {
  $path = (string) parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH);
  $base = (string) parse_url(home_url('/'), PHP_URL_PATH);
  if ($base && strpos($path, $base) === 0) $path = substr($path, strlen($base));
  return trim($path, '/') === ZJP_SLUG;
}
function zjp_time($ts) { return wp_date('j M Y, g:i A', (int) $ts, new DateTimeZone('Asia/Karachi')) . ' PKT'; }

/* Advisors: no admin bar, no wp-admin (except their profile), land on the portal after login. */
add_filter('show_admin_bar', function ($show) { return zjp_is_advisor() ? false : $show; }, 99);
add_action('admin_init', function () {
  if (!zjp_is_advisor() || wp_doing_ajax()) return;
  global $pagenow;
  if (in_array($pagenow, array('profile.php', 'admin-post.php'), true)) return;
  wp_safe_redirect(zjp_url()); exit;
});
add_filter('login_redirect', function ($to, $req, $user) {
  return ($user instanceof WP_User && zjp_is_advisor($user)) ? zjp_url() : $to;
}, 99, 3);
add_filter('wp_sitemaps_users_query_args', function ($a) { $a['role__not_in'] = array(ZJP_ROLE); return $a; });

/* ---------- content (editable) ---------- */
function zjp_default_quickstart() {
  return '<div class="zjp-placeholder"><h2>Quick Start Guide</h2><p>Welcome to the ZOUJJ Regional Advisor team.</p><p>The step-by-step Quick Start Guide for new advisors will appear here shortly. Until then, please read the <strong>Advisor SOP &amp; Honorarium</strong> tab carefully and confirm your agreement at the bottom of that tab.</p></div>';
}
function zjp_default_sop() {
  return <<<'HTML'
<h2>ZOUJJ — Senior Regional Advisor Charter &amp; SOP</h2>
<p class="zjp-meta"><strong>Nature of Work:</strong> Part-time / On-Demand (Within City)<br><strong>Central Office:</strong> Lahore Head Office</p>

<h3>1. Scope of Work</h3>
<ul>
<li><strong>Home Consultancy Visit (Book a Home Visit):</strong> Conduct home visits when assigned by Head Office. Consult families, understand their preferences, present ZOUJJ premium packages (25k / 50k / 100k), and have them scan the advisor's unique QR Code to onboard them.</li>
<li><strong>Tier-to-Tier Matchmaking Meetings:</strong> Arrange and facilitate meetings between premium clients of matching lifestyle levels (25k vs 25k, 50k vs 50k, 100k vs 100k).</li>
<li><strong>Deep Background Check (On-Demand Add-on):</strong> Conduct discreet background verifications of a candidate's office, business, or neighborhood when requested by Head Office.</li>
<li><strong>Confidential Feedback:</strong> Submit a digital report and voice note within 24 hours of completing any visit.</li>
</ul>

<h3>2. Honorarium &amp; Incentive Structure</h3>
<table class="zjp-table">
<thead><tr><th>Activity / Service Type</th><th>Advisor Honorarium / Share</th><th>Payout Condition &amp; Timeline</th></tr></thead>
<tbody>
<tr><td data-label="Activity / Service Type"><strong>1. Home Consultancy Visit</strong><br>(PKR 2,900 Client Booking)</td><td data-label="Advisor Honorarium / Share"><strong>PKR 2,000 per visit</strong><br>(Includes local travel)</td><td data-label="Payout Condition &amp; Timeline">Paid within 24–48 hours after submitting the digital consultancy report.</td></tr>
<tr><td data-label="Activity / Service Type"><strong>2. Premium Package Closing / Referral</strong><br>(25k / 50k / 100k via QR Code)</td><td data-label="Advisor Honorarium / Share"><strong>10% Honorarium</strong><br>(On every payment by client)</td><td data-label="Payout Condition &amp; Timeline">10% on Advance immediately + 10% on Balance upon marriage finalization.</td></tr>
<tr><td data-label="Activity / Service Type"><strong>3. Arranged Family Meeting</strong><br>(Tier-to-Tier Matchmaking)</td><td data-label="Advisor Honorarium / Share"><strong>PKR 500 per meeting</strong></td><td data-label="Payout Condition &amp; Timeline">Paid for each formal meeting arranged on Head Office instructions.</td></tr>
<tr><td data-label="Activity / Service Type"><strong>4. Deep Background Check</strong><br>(PKR 5,000 Add-on Service)</td><td data-label="Advisor Honorarium / Share"><strong>PKR 3,000 per inquiry</strong></td><td data-label="Payout Condition &amp; Timeline">Paid upon submitting the complete office/neighborhood verification report.</td></tr>
</tbody>
</table>
<p class="zjp-note"><strong>Marketing Expenses:</strong> Personal marketing or local travel for self-generated leads is borne by the advisor; the company only pays for Head Office-assigned visits and meetings.</p>

<h3>3. Code of Conduct</h3>
<ul>
<li><strong>No Direct Cash Collection:</strong> Advisors must never collect cash or fees directly from clients; all payments must go to official ZOUJJ accounts.</li>
<li><strong>Strict Confidentiality:</strong> Client addresses, pictures, and personal details must be kept 100% confidential.</li>
<li><strong>Central Control:</strong> Profile shortlisting and tier matching are managed exclusively by Lahore Head Office.</li>
</ul>
HTML;
}
function zjp_content($key) {
  $v = (string) get_option('zjp_' . $key, '');
  if (trim(wp_strip_all_tags($v)) === '') return $key === 'sop' ? zjp_default_sop() : zjp_default_quickstart();
  return $v;
}

/* ---------- front-end route: login, agree, render ---------- */
add_action('init', function () {
  if (!zjp_is_request()) return;
  nocache_headers();
  header('X-Robots-Tag: noindex, nofollow, noarchive', true);
  do_action('litespeed_control_set_nocache', 'zoujj advisor portal');
  $msg = '';

  if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['zjp_action'])) {
    $act = sanitize_key($_POST['zjp_action']);
    if ($act === 'login') {
      $ip = isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '';
      $rl = 'zjp_rl_' . md5($ip);
      $fails = (int) get_transient($rl);
      if ($fails >= 8) {
        $msg = 'Too many attempts. Please wait 15 minutes and try again.';
      } elseif (!isset($_POST['zjp_nonce']) || !wp_verify_nonce($_POST['zjp_nonce'], 'zjp_login')) {
        $msg = 'Your session expired. Please try again.';
      } else {
        $u = wp_signon(array(
          'user_login' => sanitize_text_field(wp_unslash(isset($_POST['log']) ? $_POST['log'] : '')),
          'user_password' => isset($_POST['pwd']) ? (string) wp_unslash($_POST['pwd']) : '',
          'remember' => !empty($_POST['remember']),
        ), is_ssl());
        if (is_wp_error($u)) {
          set_transient($rl, $fails + 1, 15 * MINUTE_IN_SECONDS);
          $msg = 'Incorrect username/email or password.';
        } else {
          wp_safe_redirect(zjp_url()); exit;
        }
      }
    } elseif ($act === 'agree' && is_user_logged_in() && zjp_can()) {
      if (isset($_POST['zjp_nonce']) && wp_verify_nonce($_POST['zjp_nonce'], 'zjp_agree') && !empty($_POST['zjp_agree'])) {
        $uid = get_current_user_id();
        if (!get_user_meta($uid, 'zjp_sop_agreed_at', true)) {
          update_user_meta($uid, 'zjp_sop_agreed_at', time());
        }
        wp_safe_redirect(zjp_url(array('tab' => 'sop', 'agreed' => '1')) . '#zjp-agree'); exit;
      }
      wp_safe_redirect(zjp_url(array('tab' => 'sop', 'agree_err' => '1')) . '#zjp-agree'); exit;
    }
  }
  status_header(200);
  header('Content-Type: text/html; charset=UTF-8');
  zjp_render($msg);
  exit;
}, 20);

function zjp_render($msg) {
  $user = wp_get_current_user();
  $logged = $user && $user->exists();
  $ok = $logged && zjp_can($user);
  $tab = (isset($_GET['tab']) && $_GET['tab'] === 'sop') ? 'sop' : 'start';
  $logo = home_url('/wp-content/uploads/2026/07/Zoujj-Logo.png');
  ?><!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>Advisor Portal — ZOUJJ</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:wght@500;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--m:#440D10;--g:#C89546;--ink:#2a1a1a;--line:#eadfdc;--soft:#faf6f5}
*{box-sizing:border-box}html,body{margin:0}body{font-family:Inter,Arial,sans-serif;color:var(--ink);background:var(--soft);line-height:1.65;font-size:15.5px}
a{color:var(--m)}a:hover{color:var(--g)}
.zjp-top{background:var(--m);color:#fff;border-bottom:3px solid var(--g)}
.zjp-top__in{max-width:1080px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.zjp-top img{height:44px;background:#fff;border-radius:8px;padding:4px 8px}
.zjp-top__t{font-family:'Bodoni Moda',serif;font-size:20px;letter-spacing:.3px}
.zjp-top__u{margin-left:auto;font-size:13.5px;opacity:.95}.zjp-top__u a{color:#fff;text-decoration:underline;margin-left:10px}.zjp-top__u a:hover{color:var(--g)}
.zjp-wrap{max-width:1080px;margin:0 auto;padding:28px 20px 60px}
.zjp-card{background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 6px 24px rgba(68,13,16,.06)}
.zjp-tabs{display:flex;gap:6px;border-bottom:2px solid var(--line);margin-bottom:0;overflow-x:auto}
.zjp-tab{appearance:none;border:0;background:none;font:600 15px Inter,Arial,sans-serif;color:#6b5555;padding:14px 18px;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}
.zjp-tab[aria-selected=true]{color:var(--m);border-bottom-color:var(--g)}
.zjp-tab:hover{color:var(--m)}
.zjp-pane{padding:30px 34px 36px}.zjp-pane[hidden]{display:none}
.zjp-pane h2{font-family:'Bodoni Moda',serif;color:var(--m);font-size:28px;line-height:1.25;margin:0 0 14px}
.zjp-pane h3{color:var(--m);font-size:19px;margin:38px 0 14px;padding-bottom:8px;border-bottom:1px solid var(--line)}
.zjp-pane h3::before{content:'';display:inline-block;width:6px;height:18px;background:var(--g);border-radius:3px;margin-right:10px;vertical-align:-2px}
.zjp-pane ul{padding-left:22px;margin:0}.zjp-pane li{margin-bottom:12px}.zjp-pane li::marker{color:var(--g)}
.zjp-meta{background:var(--soft);border-left:4px solid var(--g);padding:12px 16px;border-radius:0 8px 8px 0}
.zjp-table{width:100%;border-collapse:separate;border-spacing:0;margin:8px 0 18px;border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:14.5px}
.zjp-table th{background:var(--m);color:#fff;text-align:left;padding:14px 16px;font-weight:600;border-bottom:3px solid var(--g)}
.zjp-table td{padding:14px 16px;vertical-align:top;border-top:1px solid var(--line)}
.zjp-table tbody tr:nth-child(even) td{background:#fcf8f6}
.zjp-table td:nth-child(2) strong{color:var(--m)}
.zjp-note{background:#fff8ec;border:1px solid #f0dfbd;border-radius:10px;padding:12px 16px;font-size:14.5px}
.zjp-placeholder{text-align:center;padding:30px 10px;color:#5a4646}
.zjp-placeholder p{max-width:620px;margin:10px auto}
.zjp-agree{margin-top:40px;padding:22px 24px;border:2px solid var(--g);border-radius:12px;background:#fffdf8}
.zjp-agree label{display:flex;gap:12px;align-items:flex-start;font-weight:600;color:var(--m);cursor:pointer}
.zjp-agree input[type=checkbox]{width:20px;height:20px;accent-color:var(--m);margin-top:3px;flex:none}
.zjp-btn{display:inline-block;background:var(--m);color:#fff;border:0;border-radius:8px;padding:12px 26px;font:600 15px Inter,Arial,sans-serif;cursor:pointer;margin-top:16px}
.zjp-btn:hover{background:#5d1418}.zjp-btn:disabled{opacity:.45;cursor:not-allowed}
.zjp-ok{display:flex;gap:10px;align-items:center;color:#1d6b3a;font-weight:600}
.zjp-ok b{display:inline-flex;width:26px;height:26px;border-radius:50%;background:#1d6b3a;color:#fff;align-items:center;justify-content:center;font-size:15px}
.zjp-err{color:#a12020;font-weight:600;margin-top:10px}
.zjp-next{margin-top:26px;padding:22px 26px;border:1px dashed #d8c7c2;border-radius:14px;background:#fff;color:#6b5555}
.zjp-next h4{margin:0 0 6px;color:var(--m);font-size:16px}
.zjp-login{max-width:420px;margin:40px auto;padding:32px 30px}
.zjp-login h1{font-family:'Bodoni Moda',serif;color:var(--m);font-size:26px;margin:0 0 6px;text-align:center}
.zjp-login p.s{text-align:center;color:#6b5555;margin:0 0 22px;font-size:14px}
.zjp-login label{display:block;font-size:13px;font-weight:600;color:#555;margin:14px 0 5px}
.zjp-login input[type=text],.zjp-login input[type=password]{width:100%;padding:12px 13px;border:1px solid #ddd;border-radius:8px;font-size:15px;font-family:inherit}
.zjp-login input:focus{outline:none;border-color:var(--m);box-shadow:0 0 0 2px rgba(68,13,16,.12)}
.zjp-login .zjp-btn{width:100%}
.zjp-login .r{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:13.5px}
.zjp-login .zjp-err{text-align:center}

.zjv{margin-top:26px}.zjv-in{padding:28px 34px 34px}
.zjv h2{font-family:'Bodoni Moda',serif;color:var(--m);font-size:26px;margin:0 0 16px}
.zjv-block{margin:0 0 22px;padding:0 0 20px;border-bottom:1px solid var(--line)}
.zjv-block h3{color:var(--m);font-size:16.5px;margin:0 0 10px}.zjv-block h3 i{color:#b32d2e;font-style:normal}.zjv-block h3 small{color:#8a7676;font-weight:500}
.zjv-in-t{width:100%;padding:11px 13px;border:1px solid #ddd;border-radius:8px;font:15px Inter,Arial,sans-serif;background:#fff;margin-bottom:10px}
.zjv-in-t:focus{outline:none;border-color:var(--m);box-shadow:0 0 0 2px rgba(68,13,16,.12)}
.zjv-info{display:grid;grid-template-columns:repeat(4,1fr);gap:10px 18px;background:var(--soft);border:1px solid var(--line);border-left:4px solid var(--g);border-radius:10px;padding:14px 16px}
.zjv-info div{display:flex;flex-direction:column}.zjv-info .w{grid-column:1/-1}.zjv-info b{font-size:11.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--g)}.zjv-info span{color:var(--ink)}
.zjv-opts{display:flex;flex-direction:column;gap:8px}.zjv-row{flex-direction:row;flex-wrap:wrap}
.zjv-opt{display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:10px 14px;cursor:pointer;background:#fff}
.zjv-opt:hover{border-color:var(--g)}.zjv-opt input{accent-color:var(--m);width:18px;height:18px;flex:none;margin:0}
.zjv-opt:has(input:checked){border-color:var(--m);background:#fbf3f3;box-shadow:inset 0 0 0 1px var(--m)}
.zjv-sub{margin-top:12px;padding:12px 14px;background:#fff8ec;border:1px solid #f0dfbd;border-radius:10px}.zjv-sub>span{display:block;font-weight:600;color:var(--m);margin-bottom:8px}.zjv-sub i{color:#b32d2e;font-style:normal}
.zjv-voice{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.zjv-b{border:0;border-radius:24px;padding:11px 20px;font:600 14.5px Inter,Arial,sans-serif;cursor:pointer}
.zjv-rec{background:var(--m);color:#fff}.zjv-stop{background:#b32d2e;color:#fff;animation:zjvp 1.2s infinite}.zjv-ghost{background:#fff;color:var(--m);border:1px solid var(--m)}
@keyframes zjvp{50%{box-shadow:0 0 0 6px rgba(179,45,46,.18)}}
.zjv-timer{font:600 15px ui-monospace,Menlo,monospace;color:#b32d2e}.zjv-voice audio{height:40px;max-width:100%}
.zjv-hint{width:100%;margin:6px 0 0;font-size:13.5px;color:#6b5555}
.zjv-submit{min-width:220px;font-size:16px}
.zjv-msg{font-weight:600;margin-top:10px}.zjv-msg.ok{color:#1d6b3a}.zjv-msg.bad{color:#a12020}
.zjv-flash{background:#e9f6ee;border:1px solid #bfe3cb;color:#1d6b3a;padding:12px 16px;border-radius:10px;margin-bottom:16px;font-weight:600}
.zjv-warn{background:#fff8ec;border:1px solid #f0dfbd;padding:10px 14px;border-radius:10px}
.zjv-empty{color:#6b5555;background:var(--soft);border:1px dashed #d8c7c2;border-radius:10px;padding:18px;text-align:center}
.zjv-hh{color:var(--m);margin:26px 0 10px}.zjv-tw{overflow-x:auto}
.zjv-hist{width:100%;border-collapse:collapse;font-size:14px}.zjv-hist th{background:var(--m);color:#fff;text-align:left;padding:10px 12px}.zjv-hist td{padding:10px 12px;border-bottom:1px solid var(--line)}
.zjv-st{display:inline-block;padding:2px 10px;border-radius:10px;font-size:12.5px;color:#fff;background:#b26200}.zjv-st-paid{background:#1d6b3a}
@media(max-width:700px){.zjv-in{padding:20px 14px 26px}.zjv h2{font-size:22px}.zjv-info{grid-template-columns:1fr 1fr}.zjv-submit{width:100%}.zjv-hist{min-width:560px}}
@media(max-width:700px){
 body{font-size:15px}.zjp-wrap{padding:18px 12px 50px}.zjp-pane{padding:22px 16px 28px}.zjp-pane h2{font-size:23px}
 .zjp-top__in{padding:10px 14px}.zjp-top img{height:36px}.zjp-top__t{font-size:17px}.zjp-top__u{width:100%;margin-left:0;font-size:13px}
 .zjp-tab{padding:12px 12px;font-size:14px}
 .zjp-table,.zjp-table tbody,.zjp-table tr,.zjp-table td{display:block;width:100%}
 .zjp-table thead{display:none}.zjp-table{border:0;border-radius:0}
 .zjp-table tr{border:1px solid var(--line);border-radius:12px;margin-bottom:14px;overflow:hidden;background:#fff}
 .zjp-table tbody tr:nth-child(even) td{background:#fff}
 .zjp-table td{border-top:1px solid var(--line);padding:10px 14px}
 .zjp-table td:first-child{border-top:0;background:var(--m)!important;color:#fff}.zjp-table td:first-child strong{color:#fff}
 .zjp-table td::before{content:attr(data-label);display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--g);font-weight:700;margin-bottom:2px}
 .zjp-login{margin:20px auto;padding:26px 20px}
}
</style>
</head><body>
<header class="zjp-top"><div class="zjp-top__in">
 <a href="<?php echo esc_url(home_url('/')); ?>"><img src="<?php echo esc_url($logo); ?>" alt="ZOUJJ"></a>
 <span class="zjp-top__t">Regional Advisor Portal</span>
 <?php if ($logged) : ?><span class="zjp-top__u">Signed in as <strong><?php echo esc_html($user->display_name); ?></strong><a href="<?php echo esc_url(wp_logout_url(zjp_url())); ?>">Log out</a></span><?php endif; ?>
</div></header>
<main class="zjp-wrap">
<?php if (!$logged) : ?>
 <form class="zjp-card zjp-login" method="post" action="<?php echo esc_url(zjp_url()); ?>">
  <h1>Advisor Login</h1>
  <p class="s">For authorised ZOUJJ Regional Advisors only.</p>
  <?php if ($msg) echo '<p class="zjp-err">' . esc_html($msg) . '</p>'; ?>
  <input type="hidden" name="zjp_action" value="login">
  <input type="hidden" name="zjp_nonce" value="<?php echo esc_attr(wp_create_nonce('zjp_login')); ?>">
  <label for="zjp-log">Username or Email</label><input type="text" id="zjp-log" name="log" autocomplete="username" required>
  <label for="zjp-pwd">Password</label><input type="password" id="zjp-pwd" name="pwd" autocomplete="current-password" required>
  <div class="r"><label style="margin:0;font-weight:500;display:flex;gap:6px;align-items:center"><input type="checkbox" name="remember" value="1"> Remember me</label><a href="<?php echo esc_url(wp_lostpassword_url(zjp_url())); ?>">Forgot password?</a></div>
  <button class="zjp-btn" type="submit">Log In</button>
 </form>
<?php elseif (!$ok) : ?>
 <div class="zjp-card zjp-login"><h1>No Access</h1><p class="s">This account is not registered as a ZOUJJ Regional Advisor. Please contact Lahore Head Office.</p><a class="zjp-btn" style="text-align:center;text-decoration:none" href="<?php echo esc_url(wp_logout_url(zjp_url())); ?>">Log out</a></div>
<?php else :
  $agreed = (int) get_user_meta($user->ID, 'zjp_sop_agreed_at', true); ?>
 <div class="zjp-card">
  <div class="zjp-tabs" role="tablist">
   <button class="zjp-tab" role="tab" id="zjp-t-start" aria-controls="zjp-p-start" aria-selected="<?php echo $tab === 'start' ? 'true' : 'false'; ?>" data-tab="start">Quick Start Guide</button>
   <button class="zjp-tab" role="tab" id="zjp-t-sop" aria-controls="zjp-p-sop" aria-selected="<?php echo $tab === 'sop' ? 'true' : 'false'; ?>" data-tab="sop">Advisor SOP &amp; Honorarium</button>
  </div>
  <section class="zjp-pane" role="tabpanel" id="zjp-p-start" aria-labelledby="zjp-t-start"<?php echo $tab === 'start' ? '' : ' hidden'; ?>>
   <?php echo wp_kses_post(zjp_content('quickstart')); ?>
  </section>
  <section class="zjp-pane" role="tabpanel" id="zjp-p-sop" aria-labelledby="zjp-t-sop"<?php echo $tab === 'sop' ? '' : ' hidden'; ?>>
   <?php echo wp_kses_post(zjp_content('sop')); ?>
   <div class="zjp-agree" id="zjp-agree">
   <?php if ($agreed) : ?>
    <div class="zjp-ok"><b>&#10003;</b><span>You agreed to ZOUJJ Advisory SOPs on <?php echo esc_html(zjp_time($agreed)); ?></span></div>
   <?php else : ?>
    <form method="post" action="<?php echo esc_url(zjp_url(array('tab' => 'sop'))); ?>">
     <input type="hidden" name="zjp_action" value="agree">
     <input type="hidden" name="zjp_nonce" value="<?php echo esc_attr(wp_create_nonce('zjp_agree')); ?>">
     <label><input type="checkbox" name="zjp_agree" value="1" id="zjp-agree-cb" required> I have read, understood, and agreed to ZOUJJ Advisory SOPs</label>
     <button class="zjp-btn" type="submit" id="zjp-agree-btn" disabled>Agree &amp; Confirm</button>
     <?php if (!empty($_GET['agree_err'])) echo '<p class="zjp-err">Please tick the box to confirm.</p>'; ?>
    </form>
   <?php endif; ?>
   </div>
  </section>
 </div>
 <?php zjv_portal_section($user); ?>
<?php endif; ?>
</main>
<script>
(function(){
 var tabs=document.querySelectorAll('.zjp-tab');
 function show(t){tabs.forEach(function(b){var on=b.getAttribute('data-tab')===t;b.setAttribute('aria-selected',on?'true':'false');document.getElementById('zjp-p-'+b.getAttribute('data-tab')).hidden=!on});
  try{var u=new URL(location.href);u.searchParams.set('tab',t);u.searchParams.delete('agreed');u.searchParams.delete('agree_err');history.replaceState(null,'',u.pathname+u.search+u.hash)}catch(e){}}
 tabs.forEach(function(b){b.addEventListener('click',function(){show(b.getAttribute('data-tab'))})});
 var cb=document.getElementById('zjp-agree-cb'),bt=document.getElementById('zjp-agree-btn');
 if(cb&&bt){cb.addEventListener('change',function(){bt.disabled=!cb.checked})}
})();
</script>
</body></html><?php
}

/* ---------- wp-admin: settings + agreement status ---------- */
add_action('admin_menu', function () {
  add_submenu_page('zj-submissions', 'Advisor Portal', 'Advisor Portal', 'manage_options', 'zj-advisor-portal', 'zjp_settings_page');
}, 20);

add_action('admin_post_zjp_save', function () {
  if (!current_user_can('manage_options')) wp_die('Not allowed');
  check_admin_referer('zjp_save');
  foreach (array('quickstart', 'sop') as $k) {
    if (!empty($_POST['reset_' . $k])) { delete_option('zjp_' . $k); continue; }
    $v = isset($_POST['zjp_' . $k]) ? wp_kses_post(wp_unslash($_POST['zjp_' . $k])) : '';
    update_option('zjp_' . $k, $v, false);
  }
  wp_safe_redirect(admin_url('admin.php?page=zj-advisor-portal&saved=1')); exit;
});

function zjp_settings_page() {
  if (!current_user_can('manage_options')) wp_die('Not allowed');
  echo '<div class="wrap"><h1>Advisor Portal</h1>';
  if (!empty($_GET['saved'])) echo '<div class="notice notice-success is-dismissible"><p>Saved.</p></div>';
  echo '<p>Private portal: <a href="' . esc_url(zjp_url()) . '" target="_blank"><code>' . esc_html(zjp_url()) . '</code></a> — hidden from menus, search and search engines. Only <strong>Regional Advisor</strong> users (and admins) can open it.</p>';
  echo '<p>To add an advisor: <a href="' . esc_url(admin_url('user-new.php')) . '">Users &rarr; Add New</a>, set <strong>Role = Regional Advisor</strong>, then share the portal link and their login.</p>';
  echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
  wp_nonce_field('zjp_save');
  echo '<input type="hidden" name="action" value="zjp_save">';
  $fields = array('quickstart' => 'Tab 1 — Quick Start Guide', 'sop' => 'Tab 2 — Advisor SOP & Honorarium');
  foreach ($fields as $k => $label) {
    echo '<h2 style="margin-top:28px">' . esc_html($label) . '</h2>';
    wp_editor(zjp_content($k), 'zjp_' . $k, array('textarea_name' => 'zjp_' . $k, 'textarea_rows' => $k === 'sop' ? 22 : 12, 'media_buttons' => false));
    echo '<p><label><input type="checkbox" name="reset_' . esc_attr($k) . '" value="1"> Reset this tab to the original text</label></p>';
  }
  submit_button('Save portal content');
  echo '</form>';
  $advisors = get_users(array('role' => ZJP_ROLE, 'orderby' => 'registered', 'order' => 'DESC'));
  echo '<h2 style="margin-top:30px">Advisors &amp; SOP agreement</h2>';
  echo '<table class="widefat striped" style="max-width:900px"><thead><tr><th>Name</th><th>Username</th><th>Email</th><th>SOP agreed</th></tr></thead><tbody>';
  if (!$advisors) echo '<tr><td colspan="4">No Regional Advisors yet.</td></tr>';
  foreach ($advisors as $a) {
    $t = (int) get_user_meta($a->ID, 'zjp_sop_agreed_at', true);
    echo '<tr><td><a href="' . esc_url(get_edit_user_link($a->ID)) . '">' . esc_html($a->display_name) . '</a></td><td>' . esc_html($a->user_login) . '</td><td>' . esc_html($a->user_email) . '</td><td>' . ($t ? esc_html(zjp_time($t)) : '<span style="color:#a12020">Not yet</span>') . '</td></tr>';
  }
  echo '</tbody></table></div>';
}

add_filter('manage_users_columns', function ($c) { $c['zjp_sop'] = 'SOP Agreed'; return $c; });
add_filter('manage_users_custom_column', function ($out, $col, $uid) {
  if ($col !== 'zjp_sop') return $out;
  $u = get_userdata($uid);
  if (!$u || !in_array(ZJP_ROLE, (array) $u->roles, true)) return '—';
  $t = (int) get_user_meta($uid, 'zjp_sop_agreed_at', true);
  return $t ? esc_html(zjp_time($t)) : '<span style="color:#a12020">Not yet</span>';
}, 10, 3);

/* Advisors must not be discoverable: no public author archive. */
add_action('template_redirect', function () {
  if (!is_author()) return;
  $a = get_queried_object();
  if ($a instanceof WP_User && in_array(ZJP_ROLE, (array) $a->roles, true)) {
    global $wp_query; $wp_query->set_404(); status_header(404); nocache_headers();
  }
}, 1);

/* ======================================================================
 * Regional Advisor Portal — Part 2 (v1.6.0)
 * Head Office assigns visits (client submission -> advisor). Advisors see only
 * their own visits in the portal, file a digital verification report with an
 * optional voice note (stored privately, admin-only streaming), server time +
 * optional GPS. Payout status + honorarium per visit; unread badge in wp-admin.
 * ==================================================================== */
add_action('init', function () {
  register_post_type('zj_visit', array(
    'label' => 'Advisor Visits', 'public' => false, 'show_ui' => false, 'show_in_rest' => false,
    'exclude_from_search' => true, 'publicly_queryable' => false, 'query_var' => false, 'rewrite' => false,
    'supports' => array('title'), 'capability_type' => 'post', 'map_meta_cap' => true,
  ));
});

function zjv_labels($k = null) {
  static $L = array(
    'type' => array('home' => 'Home Consultancy Visit (PKR 2,900)', 'bg' => 'Deep Background Check (PKR 5,000 Add-on)'),
    'type_short' => array('home' => 'Home Consultancy Visit', 'bg' => 'Deep Background Check'),
    'standing' => array('posh' => 'Posh / Upper', 'upper_middle' => 'Upper-Middle', 'middle' => 'Middle'),
    'conversion' => array('closed' => 'Closed on Spot via QR Code (25k / 50k / 100k)', 'followup' => 'Follow-up Needed (2–3 Days)', 'not_serious' => 'Not Serious'),
    'package' => array('25k' => '25k', '50k' => '50k', '100k' => '100k'),
    'recommendation' => array('approved' => 'Approved (ZOUJJ Verified)', 'hold' => 'Hold / Needs Head Office Review', 'rejected' => 'Rejected'),
    'status' => array('assigned' => 'Assigned — Awaiting Report', 'submitted' => 'Report Submitted — Ready for Honorarium Payout', 'paid' => 'Honorarium Paid'),
  );
  return $k === null ? $L : $L[$k];
}
function zjv_label($group, $key) { $g = zjv_labels($group); return isset($g[$key]) ? $g[$key] : (string) $key; }
function zjv_honorarium($type) { return $type === 'bg' ? 3000 : 2000; }
function zjv_pkr($n) { return 'PKR ' . number_format((int) $n); }
function zjv_meta($id, $k) { return get_post_meta($id, '_zjv_' . $k, true); }
function zjv_client_name($sub) { return zj_sub_field((array) get_post_meta($sub, '_zj_fields', true), 'Name'); }
function zjv_client_city($sub) {
  $f = (array) get_post_meta($sub, '_zj_fields', true);
  foreach (array('Current City', 'Home City', 'Overseas Countries') as $k) { $c = zj_sub_field($f, $k); if ($c !== '') return $c; }
  return '';
}
function zjv_visits($args = array()) {
  $q = array('post_type' => 'zj_visit', 'post_status' => 'private', 'numberposts' => 300, 'orderby' => 'date', 'order' => 'DESC', 'meta_query' => array());
  foreach (array('advisor', 'sub', 'status', 'unread') as $k) {
    if (isset($args[$k]) && $args[$k] !== '') $q['meta_query'][] = array('key' => '_zjv_' . $k, 'value' => (string) $args[$k]);
  }
  if (isset($args['rec']) && $args['rec'] !== '') $q['meta_query'][] = array('key' => '_zjv_rec', 'value' => (string) $args['rec']);
  if (isset($args['type']) && $args['type'] !== '') $q['meta_query'][] = array('key' => '_zjv_type', 'value' => (string) $args['type']);
  return get_posts($q);
}
function zjv_unread_count() {
  static $n = null;
  if ($n === null) $n = count(get_posts(array('post_type' => 'zj_visit', 'post_status' => 'private', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => '_zjv_unread', 'meta_value' => '1')));
  return $n;
}

/* ---------- private audio storage ---------- */
function zjv_audio_dir() {
  $u = wp_upload_dir();
  $d = trailingslashit($u['basedir']) . 'zj-private-audio';
  if (!is_dir($d)) wp_mkdir_p($d);
  if (!file_exists($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "# Zoujj advisor voice notes: never served directly\nRequire all denied\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\nOptions -Indexes\n");
  if (!file_exists($d . '/index.php')) @file_put_contents($d . '/index.php', "<?php\n// Silence is golden.\n");
  return $d;
}
function zjv_audio_path($vid) {
  $f = basename((string) zjv_meta($vid, 'audio'));
  if ($f === '' || !preg_match('/^[A-Za-z0-9_\-]+\.(webm|ogg|m4a)$/', $f)) return '';
  $p = zjv_audio_dir() . '/' . $f;
  return file_exists($p) ? $p : '';
}
function zjv_sniff_audio($path) {
  $h = @fopen($path, 'rb'); if (!$h) return '';
  $b = fread($h, 16); fclose($h);
  if (strlen($b) < 12) return '';
  if (substr($b, 0, 4) === "\x1A\x45\xDF\xA3") return 'webm';
  if (substr($b, 0, 4) === 'OggS') return 'ogg';
  if (substr($b, 4, 4) === 'ftyp') return 'm4a';
  return '';
}
function zjv_mime($ext) { return $ext === 'ogg' ? 'audio/ogg' : ($ext === 'm4a' ? 'audio/mp4' : 'audio/webm'); }
function zjv_delete_audio($vid) { $p = zjv_audio_path($vid); if ($p) @unlink($p); }

add_action('before_delete_post', function ($id) {
  $t = get_post_type($id);
  if ($t === 'zj_visit') zjv_delete_audio($id);
  if ($t === 'zj_submission') foreach (zjv_visits(array('sub' => $id)) as $v) wp_delete_post($v->ID, true);
});

/* Admin-only audio stream (supports Range so the player can seek). */
add_action('admin_post_zjv_audio', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !isset($_GET['_wpnonce']) || !wp_verify_nonce($_GET['_wpnonce'], 'zjv_audio_' . $id)) {
    status_header(403); wp_die('Not allowed', 'Not allowed', array('response' => 403));
  }
  $p = zjv_audio_path($id);
  if (!$p) { status_header(404); wp_die('Not found', 'Not found', array('response' => 404)); }
  $size = filesize($p); $start = 0; $end = $size - 1;
  while (ob_get_level()) ob_end_clean();
  header('Content-Type: ' . zjv_mime(pathinfo($p, PATHINFO_EXTENSION)));
  header('Accept-Ranges: bytes');
  header('Cache-Control: private, no-store');
  header('X-Robots-Tag: noindex');
  header('Content-Disposition: inline; filename="visit-' . $id . '.' . pathinfo($p, PATHINFO_EXTENSION) . '"');
  if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
    if ($m[1] !== '') { $start = (int) $m[1]; if ($m[2] !== '') $end = min((int) $m[2], $size - 1); }
    elseif ($m[2] !== '') { $start = max(0, $size - (int) $m[2]); }
    if ($start > $end || $start >= $size) { status_header(416); header('Content-Range: bytes */' . $size); exit; }
    status_header(206); header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
  } else { status_header(200); }
  header('Content-Length: ' . ($end - $start + 1));
  $fh = fopen($p, 'rb'); fseek($fh, $start); $left = $end - $start + 1;
  while ($left > 0 && !feof($fh)) { $chunk = fread($fh, min(65536, $left)); echo $chunk; $left -= strlen($chunk); flush(); }
  fclose($fh); exit;
});

/* ---------- advisor: submit a report (AJAX, logged-in only) ---------- */
add_action('wp_ajax_zjv_submit', function () {
  if (!check_ajax_referer('zjv_submit', 'nonce', false)) wp_send_json_error(array('message' => 'Session expired — reload the page.'), 403);
  if (!zjp_can()) wp_send_json_error(array('message' => 'Not allowed.'), 403);
  $uid = get_current_user_id();
  $vid = isset($_POST['visit']) ? absint($_POST['visit']) : 0;
  $v = $vid ? get_post($vid) : null;
  if (!$v || $v->post_type !== 'zj_visit' || (int) zjv_meta($vid, 'advisor') !== $uid) wp_send_json_error(array('message' => 'This visit is not assigned to you.'), 403);
  if (zjv_meta($vid, 'status') !== 'assigned') wp_send_json_error(array('message' => 'A report was already submitted for this visit.'), 409);
  $r = array();
  foreach (array('type', 'standing', 'conversion', 'recommendation') as $k) {
    $val = isset($_POST[$k]) ? sanitize_key(wp_unslash($_POST[$k])) : '';
    if (!array_key_exists($val, zjv_labels($k))) wp_send_json_error(array('message' => 'Please complete all required fields.'), 400);
    $r[$k] = $val;
  }
  $r['package'] = '';
  if ($r['conversion'] === 'closed') {
    $pk = isset($_POST['package']) ? sanitize_text_field(wp_unslash($_POST['package'])) : '';
    if (!array_key_exists($pk, zjv_labels('package'))) wp_send_json_error(array('message' => 'Please choose which package was closed.'), 400);
    $r['package'] = $pk;
  }
  $r['notes'] = isset($_POST['notes']) ? sanitize_textarea_field(mb_substr(wp_unslash((string) $_POST['notes']), 0, 2000)) : '';
  // Location (optional)
  $geo = array('shared' => false, 'reason' => 'Location not shared');
  if (isset($_POST['lat'], $_POST['lng']) && is_numeric($_POST['lat']) && is_numeric($_POST['lng'])) {
    $lat = (float) $_POST['lat']; $lng = (float) $_POST['lng'];
    if ($lat >= -90 && $lat <= 90 && $lng >= -180 && $lng <= 180) {
      $geo = array('shared' => true, 'lat' => round($lat, 6), 'lng' => round($lng, 6), 'acc' => isset($_POST['acc']) && is_numeric($_POST['acc']) ? (int) $_POST['acc'] : null);
    }
  }
  // Voice note (optional): <= 10 MB, real webm/ogg/mp4 audio container.
  $audio = '';
  if (!empty($_FILES['audio']) && (int) $_FILES['audio']['error'] !== UPLOAD_ERR_NO_FILE) {
    $f = $_FILES['audio'];
    if ((int) $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) wp_send_json_error(array('message' => 'Voice note upload failed — please try again.'), 400);
    if ((int) $f['size'] <= 0 || (int) $f['size'] > 10 * MB_IN_BYTES) wp_send_json_error(array('message' => 'Voice note is too large (max 10 MB).'), 400);
    $ext = zjv_sniff_audio($f['tmp_name']);
    if (!$ext) wp_send_json_error(array('message' => 'Unsupported audio format.'), 400);
    $name = 'v' . $vid . '-' . wp_generate_password(28, false, false) . '.' . $ext;
    if (!@move_uploaded_file($f['tmp_name'], zjv_audio_dir() . '/' . $name)) wp_send_json_error(array('message' => 'Could not store the voice note.'), 500);
    $audio = $name;
  }
  $r['submitted_at'] = time();
  $r['geo'] = $geo;
  $r['ua'] = isset($_SERVER['HTTP_USER_AGENT']) ? sanitize_text_field(mb_substr($_SERVER['HTTP_USER_AGENT'], 0, 200)) : '';
  update_post_meta($vid, '_zjv_report', $r);
  update_post_meta($vid, '_zjv_rec', $r['recommendation']);
  update_post_meta($vid, '_zjv_type', $r['type']);
  update_post_meta($vid, '_zjv_honorarium', zjv_honorarium($r['type']));
  if ($audio) update_post_meta($vid, '_zjv_audio', $audio);
  update_post_meta($vid, '_zjv_status', 'submitted');
  update_post_meta($vid, '_zjv_unread', '1');
  wp_send_json_success(array('message' => 'Report submitted. Thank you!', 'audio' => (bool) $audio, 'geo' => $geo['shared']));
});

/* ---------- advisor portal section ---------- */
function zjv_portal_section($user) {
  $mine = zjv_visits(array('advisor' => $user->ID));
  $pending = array(); $done = array();
  foreach ($mine as $v) { if (zjv_meta($v->ID, 'status') === 'assigned') $pending[] = $v; else $done[] = $v; }
  $data = array();
  foreach ($pending as $v) {
    $sub = (int) zjv_meta($v->ID, 'sub');
    $data[] = array('id' => $v->ID, 'client' => '#' . $sub, 'name' => zjv_client_name($sub), 'city' => (string) zjv_meta($v->ID, 'city'),
      'address' => (string) zjv_meta($v->ID, 'address'), 'note' => (string) zjv_meta($v->ID, 'note'), 'type' => (string) zjv_meta($v->ID, 'type'),
      'typeLabel' => zjv_label('type_short', zjv_meta($v->ID, 'type')), 'assigned' => zjp_time((int) zjv_meta($v->ID, 'assigned_at')));
  }
  $agreed = (int) get_user_meta($user->ID, 'zjp_sop_agreed_at', true);
  $radio = function ($name, $group, $req = true) {
    $o = '';
    foreach (zjv_labels($group) as $k => $l) $o .= '<label class="zjv-opt"><input type="radio" name="' . esc_attr($name) . '" value="' . esc_attr($k) . '"' . ($req ? ' required' : '') . '><span>' . esc_html($l) . '</span></label>';
    return $o;
  };
  ?>
 <section class="zjp-card zjv" id="zjp-dashboard">
  <div class="zjv-in">
  <h2>My Assigned Visits &amp; Reports</h2>
  <?php if (!empty($_GET['done'])) echo '<div class="zjv-flash">&#10003; Your report was submitted to Head Office.</div>'; ?>
  <?php if (!$agreed && zjp_is_advisor($user)) echo '<p class="zjv-warn">Please read and agree to the <a href="' . esc_url(zjp_url(array('tab' => 'sop'))) . '#zjp-agree">Advisor SOP</a> before your first visit.</p>'; ?>
  <?php if (!$pending) : ?>
   <p class="zjv-empty">No visits are assigned to you right now. Head Office will assign your next visit here.</p>
  <?php else : ?>
  <form id="zjv-form" novalidate>
   <div class="zjv-block">
    <h3>1. Select assigned client</h3>
    <input type="search" id="zjv-q" class="zjv-in-t" placeholder="Search by client ID, name or city" autocomplete="off">
    <select id="zjv-visit" name="visit" class="zjv-in-t" required></select>
    <div id="zjv-info" class="zjv-info" hidden></div>
   </div>
   <div class="zjv-block"><h3>2. Visit Type <i>*</i></h3><div class="zjv-opts"><?php echo $radio('type', 'type'); ?></div></div>
   <div class="zjv-block"><h3>3. Residence &amp; Family Standing <i>*</i></h3><div class="zjv-opts zjv-row"><?php echo $radio('standing', 'standing'); ?></div></div>
   <div class="zjv-block"><h3>4. Package Conversion Status <i>*</i></h3><div class="zjv-opts"><?php echo $radio('conversion', 'conversion'); ?></div>
    <div id="zjv-pkg" class="zjv-sub" hidden><span>Which package? <i>*</i></span><div class="zjv-opts zjv-row"><?php echo $radio('package', 'package', false); ?></div></div></div>
   <div class="zjv-block"><h3>5. Final Recommendation <i>*</i></h3><div class="zjv-opts"><?php echo $radio('recommendation', 'recommendation'); ?></div></div>
   <div class="zjv-block"><h3>6. Short Notes <small>(optional)</small></h3><textarea name="notes" class="zjv-in-t" rows="4" maxlength="2000" placeholder="Written comments for Head Office"></textarea></div>
   <div class="zjv-block"><h3>7. Voice Feedback <small>(optional, up to 3 minutes)</small></h3>
    <div class="zjv-voice">
     <button type="button" class="zjv-b zjv-rec" id="zjv-rec">&#127908; Record Voice Feedback</button>
     <button type="button" class="zjv-b zjv-stop" id="zjv-stop" hidden>&#9632; Stop</button>
     <span class="zjv-timer" id="zjv-timer" hidden>0:00 / 3:00</span>
     <audio id="zjv-prev" controls hidden></audio>
     <button type="button" class="zjv-b zjv-ghost" id="zjv-rerec" hidden>Re-record</button>
     <button type="button" class="zjv-b zjv-ghost" id="zjv-del" hidden>Remove</button>
     <p class="zjv-hint" id="zjv-vmsg"></p>
    </div>
   </div>
   <p class="zjv-hint">Date, time and (if you allow it) your GPS location are recorded automatically when you submit.</p>
   <button type="submit" class="zjp-btn zjv-submit" id="zjv-submit" disabled>Submit Report</button>
   <p class="zjv-msg" id="zjv-msg" role="status"></p>
  </form>
  <script>window.ZJV={visits:<?php echo wp_json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>,ajax:<?php echo wp_json_encode(admin_url('admin-ajax.php')); ?>,nonce:<?php echo wp_json_encode(wp_create_nonce('zjv_submit')); ?>,done:<?php echo wp_json_encode(zjp_url(array('done' => 1)) . '#zjp-dashboard'); ?>};</script>
  <?php endif; ?>
  <?php if ($done) : ?>
   <h3 class="zjv-hh">Submitted reports</h3>
   <div class="zjv-tw"><table class="zjv-hist"><thead><tr><th>Client</th><th>Visit</th><th>Submitted</th><th>Honorarium</th><th>Status</th></tr></thead><tbody>
   <?php foreach ($done as $v) { $r = (array) zjv_meta($v->ID, 'report'); $st = zjv_meta($v->ID, 'status');
     echo '<tr><td>#' . (int) zjv_meta($v->ID, 'sub') . ' ' . esc_html(zjv_client_name((int) zjv_meta($v->ID, 'sub'))) . '</td><td>' . esc_html(zjv_label('type_short', zjv_meta($v->ID, 'type'))) . '</td><td>' . (!empty($r['submitted_at']) ? esc_html(zjp_time($r['submitted_at'])) : '—') . '</td><td>' . esc_html(zjv_pkr(zjv_meta($v->ID, 'honorarium'))) . '</td><td><span class="zjv-st zjv-st-' . esc_attr($st) . '">' . esc_html($st === 'paid' ? 'Paid' : 'Ready for payout') . '</span></td></tr>'; } ?>
   </tbody></table></div>
  <?php endif; ?>
  </div>
 </section>
 <script>
 (function(){
  var Z=window.ZJV,f=document.getElementById('zjv-form');if(!Z||!f)return;
  var q=document.getElementById('zjv-q'),sel=document.getElementById('zjv-visit'),info=document.getElementById('zjv-info'),btn=document.getElementById('zjv-submit'),msg=document.getElementById('zjv-msg');
  function esc(s){var d=document.createElement('div');d.textContent=s==null?'':String(s);return d.innerHTML}
  function fill(){var t=(q.value||'').toLowerCase().trim(),cur=sel.value;sel.options.length=0;var o=document.createElement('option');o.value='';o.textContent=Z.visits.length?'Select a client…':'No visits';sel.add(o);
   Z.visits.forEach(function(v){var s=(v.client+' '+v.name+' '+v.city+' '+v.typeLabel).toLowerCase();if(t&&s.indexOf(t)<0)return;var o=document.createElement('option');o.value=v.id;o.textContent=v.client+' — '+v.name+(v.city?' — '+v.city:'')+' ('+v.typeLabel+')';sel.add(o)});
   sel.value=cur;if(sel.value!==cur)sel.value='';if(t&&sel.options.length===2){sel.selectedIndex=1}show()}
  var lastId=null;
  function cur(){var id=+sel.value;return Z.visits.filter(function(v){return v.id===id})[0]}
  function show(){var v=cur();if(!v){info.hidden=true;check();return}
   info.innerHTML='<div><b>Client ID</b><span>'+esc(v.client)+'</span></div><div><b>Name</b><span>'+esc(v.name)+'</span></div><div><b>City</b><span>'+esc(v.city||'—')+'</span></div><div><b>Assigned visit</b><span>'+esc(v.typeLabel)+'</span></div><div class="w"><b>Address / where to visit</b><span>'+esc(v.address||'—').replace(/\n/g,'<br>')+'</span></div>'+(v.note?'<div class="w"><b>Head Office note</b><span>'+esc(v.note).replace(/\n/g,'<br>')+'</span></div>':'')+'<div class="w"><b>Assigned on</b><span>'+esc(v.assigned)+'</span></div>';
   info.hidden=false;if(lastId!==v.id){lastId=v.id;var r=f.querySelector('input[name=type][value="'+v.type+'"]');if(r)r.checked=true}check()}
  function val(n){var r=f.querySelector('input[name='+n+']:checked');return r?r.value:''}
  var recording=false,busy=false,blob=null;
  function check(){var c=val('conversion');document.getElementById('zjv-pkg').hidden=c!=='closed';
   var ok=!!cur()&&val('type')&&val('standing')&&c&&val('recommendation')&&(c!=='closed'||val('package'));btn.disabled=!ok||recording||busy}
  q.addEventListener('input',fill);sel.addEventListener('change',show);f.addEventListener('change',check);
  /* voice recorder */
  var R=document.getElementById('zjv-rec'),S=document.getElementById('zjv-stop'),T=document.getElementById('zjv-timer'),P=document.getElementById('zjv-prev'),RR=document.getElementById('zjv-rerec'),D=document.getElementById('zjv-del'),VM=document.getElementById('zjv-vmsg');
  var rec=null,chunks=[],stream=null,t0=0,tick=null,MAX=180;
  function fmt(s){s=Math.floor(s);return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
  function pick(){if(!window.MediaRecorder)return null;var L=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus','audio/ogg'];for(var i=0;i<L.length;i++){try{if(MediaRecorder.isTypeSupported(L[i]))return L[i]}catch(e){}}return ''}
  function ui(state){R.hidden=state!=='idle';S.hidden=state!=='rec';T.hidden=state==='idle';P.hidden=state!=='done';RR.hidden=state!=='done';D.hidden=state!=='done'}
  function start(){var m=pick();if(m===null||!navigator.mediaDevices){VM.textContent='Voice recording is not supported in this browser. You can still submit the report.';return}
   VM.textContent='';navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){stream=st;chunks=[];blob=null;
    try{rec=m?new MediaRecorder(st,{mimeType:m}):new MediaRecorder(st)}catch(e){rec=new MediaRecorder(st)}
    rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data)};
    rec.onstop=function(){clearInterval(tick);recording=false;stream.getTracks().forEach(function(t){t.stop()});
     blob=new Blob(chunks,{type:(rec.mimeType||m||'audio/webm').split(';')[0]});
     if(blob.size>10*1024*1024){blob=null;VM.textContent='Recording is too large; please record a shorter note.';ui('idle')}else{P.src=URL.createObjectURL(blob);ui('done');VM.textContent='Recorded '+fmt((Date.now()-t0)/1000)+'. Listen to it, re-record, or submit with the report.'}check()};
    rec.start(1000);recording=true;t0=Date.now();T.textContent='0:00 / 3:00';ui('rec');check();
    tick=setInterval(function(){var s=(Date.now()-t0)/1000;T.textContent=fmt(s)+' / 3:00';if(s>=MAX&&rec.state==='recording'){rec.stop();VM.textContent='Maximum length (3 minutes) reached.'}},250);
   }).catch(function(){VM.textContent='Microphone permission was denied. You can still submit without a voice note.'})}
  R.onclick=start;S.onclick=function(){if(rec&&rec.state==='recording')rec.stop()};
  RR.onclick=function(){blob=null;P.removeAttribute('src');ui('idle');start()};
  D.onclick=function(){blob=null;P.removeAttribute('src');ui('idle');VM.textContent='';check()};
  /* submit */
  function geo(){return new Promise(function(res){if(!navigator.geolocation)return res(null);var done=false;setTimeout(function(){if(!done){done=true;res(null)}},12000);
   navigator.geolocation.getCurrentPosition(function(p){if(!done){done=true;res(p)}},function(){if(!done){done=true;res(null)}},{enableHighAccuracy:true,timeout:10000,maximumAge:60000})})}
  f.addEventListener('submit',function(e){e.preventDefault();check();if(btn.disabled)return;busy=true;check();btn.textContent='Getting location…';msg.textContent='';msg.className='zjv-msg';
   geo().then(function(p){var fd=new FormData(f);fd.append('action','zjv_submit');fd.append('nonce',Z.nonce);
    if(p){fd.append('lat',p.coords.latitude);fd.append('lng',p.coords.longitude);fd.append('acc',Math.round(p.coords.accuracy||0))}
    if(blob){var ext=/mp4/.test(blob.type)?'m4a':(/ogg/.test(blob.type)?'ogg':'webm');fd.append('audio',blob,'voice.'+ext)}
    btn.textContent='Submitting…';
    return fetch(Z.ajax,{method:'POST',body:fd,credentials:'same-origin'}).then(function(r){return r.json()}).then(function(j){
     if(j&&j.success){msg.className='zjv-msg ok';msg.textContent=j.data.message;setTimeout(function(){location.href=Z.done},900)}
     else{throw new Error(j&&j.data&&j.data.message?j.data.message:'Could not submit.')}})
   }).catch(function(err){busy=false;btn.textContent='Submit Report';msg.className='zjv-msg bad';msg.textContent=err.message||'Network error — please try again.';check()})});
  fill();
 })();
 </script>
  <?php
}

/* ---------- admin: notifications badge ---------- */
add_action('admin_menu', function () {
  add_submenu_page('zj-submissions', 'Advisor Reports', 'Advisor Reports', 'manage_options', 'zj-advisor-reports', 'zjv_reports_page');
}, 21);
add_action('admin_menu', function () {
  global $menu, $submenu;
  $n = zjv_unread_count(); if (!$n) return;
  $b = ' <span class="awaiting-mod count-' . $n . '"><span class="pending-count">' . $n . '</span></span>';
  foreach ((array) $menu as $i => $m) if (isset($m[2]) && $m[2] === 'zj-submissions') $menu[$i][0] .= $b;
  if (!empty($submenu['zj-submissions'])) foreach ($submenu['zj-submissions'] as $i => $m) if ($m[2] === 'zj-advisor-reports') $submenu['zj-submissions'][$i][0] .= $b;
}, 99);
add_action('admin_notices', function () {
  if (!current_user_can('manage_options')) return;
  $n = zjv_unread_count(); if (!$n) return;
  $s = get_current_screen(); if ($s && strpos((string) $s->id, 'zj-advisor-reports') !== false) return;
  echo '<div class="notice notice-info"><p><strong>Zoujj:</strong> ' . (int) $n . ' new advisor report' . ($n > 1 ? 's' : '') . ' — <a href="' . esc_url(admin_url('admin.php?page=zj-advisor-reports&unread=1')) . '">review now</a>.</p></div>';
});

/* ---------- admin: actions ---------- */
add_action('admin_post_zjv_assign', function () {
  if (!current_user_can('manage_options')) wp_die('Not allowed');
  check_admin_referer('zjv_assign');
  $sub = isset($_POST['sub']) ? absint($_POST['sub']) : 0;
  $adv = isset($_POST['advisor']) ? absint($_POST['advisor']) : 0;
  $type = isset($_POST['type']) ? sanitize_key($_POST['type']) : '';
  $back = isset($_POST['back']) ? esc_url_raw(wp_unslash($_POST['back'])) : admin_url('admin.php?page=zj-advisor-reports');
  $sp = get_post($sub); $u = get_userdata($adv);
  if (!$sp || $sp->post_type !== 'zj_submission' || !$u || !in_array(ZJP_ROLE, (array) $u->roles, true) || !in_array($type, array('home', 'bg'), true)) {
    wp_safe_redirect(add_query_arg('zjv_err', 1, $back)); exit;
  }
  $vid = wp_insert_post(array('post_type' => 'zj_visit', 'post_status' => 'private', 'post_title' => 'Visit — #' . $sub . ' ' . zjv_client_name($sub) . ' — ' . $u->display_name), true);
  if (is_wp_error($vid)) { wp_safe_redirect(add_query_arg('zjv_err', 1, $back)); exit; }
  update_post_meta($vid, '_zjv_sub', (string) $sub);
  update_post_meta($vid, '_zjv_advisor', (string) $adv);
  update_post_meta($vid, '_zjv_type', $type);
  update_post_meta($vid, '_zjv_assigned_type', $type);
  update_post_meta($vid, '_zjv_address', sanitize_textarea_field(wp_unslash(isset($_POST['address']) ? $_POST['address'] : '')));
  update_post_meta($vid, '_zjv_city', sanitize_text_field(wp_unslash(isset($_POST['city']) ? $_POST['city'] : '')));
  update_post_meta($vid, '_zjv_note', sanitize_textarea_field(wp_unslash(isset($_POST['note']) ? $_POST['note'] : '')));
  update_post_meta($vid, '_zjv_status', 'assigned');
  update_post_meta($vid, '_zjv_honorarium', zjv_honorarium($type));
  update_post_meta($vid, '_zjv_assigned_at', time());
  wp_safe_redirect(add_query_arg('zjv_assigned', $vid, $back)); exit;
});
add_action('admin_post_zjv_paid', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !check_admin_referer('zjv_paid_' . $id)) wp_die('Not allowed');
  if (get_post_type($id) === 'zj_visit' && zjv_meta($id, 'status') === 'submitted') {
    update_post_meta($id, '_zjv_status', 'paid'); update_post_meta($id, '_zjv_paid_at', time()); delete_post_meta($id, '_zjv_unread');
  }
  wp_safe_redirect(wp_get_referer() ? wp_get_referer() : admin_url('admin.php?page=zj-advisor-reports&visit=' . $id)); exit;
});
add_action('admin_post_zjv_delete', function () {
  $id = isset($_GET['id']) ? absint($_GET['id']) : 0;
  if (!current_user_can('manage_options') || !check_admin_referer('zjv_delete_' . $id)) wp_die('Not allowed');
  if (get_post_type($id) === 'zj_visit') wp_delete_post($id, true);
  wp_safe_redirect(admin_url('admin.php?page=zj-advisor-reports&deleted=1')); exit;
});

/* ---------- admin: rendering ---------- */
function zjv_advisors() { return get_users(array('role' => ZJP_ROLE, 'orderby' => 'display_name')); }
function zjv_user_name($id) { $u = get_userdata((int) $id); return $u ? $u->display_name . ' (' . $u->user_login . ')' : '(deleted user #' . (int) $id . ')'; }

function zjv_assign_form($sub = 0) {
  $adv = zjv_advisors();
  $back = $sub ? admin_url('admin.php?page=zj-submissions&view=' . $sub) : admin_url('admin.php?page=zj-advisor-reports');
  echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="background:#fff;border:1px solid #dcdcde;padding:14px 18px;max-width:760px">';
  wp_nonce_field('zjv_assign');
  echo '<input type="hidden" name="action" value="zjv_assign"><input type="hidden" name="back" value="' . esc_attr($back) . '">';
  echo '<table class="form-table" role="presentation" style="margin:0">';
  if ($sub) {
    echo '<input type="hidden" name="sub" value="' . (int) $sub . '">';
  } else {
    $subs = get_posts(array('post_type' => 'zj_submission', 'post_status' => 'any', 'numberposts' => 300, 'orderby' => 'date', 'order' => 'DESC'));
    echo '<tr><th><label for="zjv-sub">Client (submission)</label></th><td><select name="sub" id="zjv-sub" required style="min-width:320px"><option value="">Select…</option>';
    foreach ($subs as $s) echo '<option value="' . (int) $s->ID . '" data-city="' . esc_attr(zjv_client_city($s->ID)) . '">#' . (int) $s->ID . ' — ' . esc_html(zjv_client_name($s->ID)) . ' — ' . esc_html(zjv_client_city($s->ID)) . '</option>';
    echo '</select></td></tr>';
  }
  echo '<tr><th><label for="zjv-adv">Advisor</label></th><td>';
  if (!$adv) echo '<em>No Regional Advisors yet — add one under <a href="' . esc_url(admin_url('user-new.php')) . '">Users → Add New</a> (Role: Regional Advisor).</em>';
  else { echo '<select name="advisor" id="zjv-adv" required><option value="">Select…</option>'; foreach ($adv as $a) echo '<option value="' . (int) $a->ID . '">' . esc_html($a->display_name . ' (' . $a->user_login . ')') . '</option>'; echo '</select>'; }
  echo '</td></tr>';
  echo '<tr><th>Visit type</th><td><label><input type="radio" name="type" value="home" checked> Home Consultancy Visit</label> &nbsp; <label><input type="radio" name="type" value="bg"> Deep Background Check</label></td></tr>';
  echo '<tr><th><label for="zjv-city">City / area</label></th><td><input type="text" name="city" id="zjv-city" class="regular-text" value="' . esc_attr($sub ? zjv_client_city($sub) : '') . '"></td></tr>';
  echo '<tr><th><label for="zjv-addr">Address / place to visit</label></th><td><textarea name="address" id="zjv-addr" rows="2" class="large-text" placeholder="House / office / neighbourhood to visit"></textarea></td></tr>';
  echo '<tr><th><label for="zjv-note">Head Office note</label></th><td><textarea name="note" id="zjv-note" rows="2" class="large-text" placeholder="Optional instructions for the advisor"></textarea><p class="description">The advisor sees only: client ID, name, city, this address and note. No phone numbers or other profile data.</p></td></tr>';
  echo '</table>';
  echo '<p><button class="button button-primary"' . ($adv ? '' : ' disabled') . '>Assign visit</button></p></form>';
  if (!$sub) echo '<script>(function(){var s=document.getElementById("zjv-sub"),c=document.getElementById("zjv-city");if(s&&c)s.addEventListener("change",function(){var o=s.options[s.selectedIndex];if(o&&!c.value)c.value=o.getAttribute("data-city")||""})})();</script>';
}

function zjv_status_badge($st) {
  $c = array('assigned' => '#646970', 'submitted' => '#b26200', 'paid' => '#1d6b3a');
  return '<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;color:#fff;background:' . (isset($c[$st]) ? $c[$st] : '#646970') . '">' . esc_html(zjv_label('status', $st)) . '</span>';
}

function zjv_visit_html($vid) {
  $st = zjv_meta($vid, 'status'); $r = (array) zjv_meta($vid, 'report'); $sub = (int) zjv_meta($vid, 'sub');
  $h = '<div style="background:#fff;border:1px solid #dcdcde;border-left:4px solid #440D10;padding:14px 18px;margin:0 0 14px;max-width:900px">';
  $h .= '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><strong style="font-size:15px">Visit #' . (int) $vid . ' — ' . esc_html(zjv_label('type_short', zjv_meta($vid, 'type'))) . '</strong>' . zjv_status_badge($st) . '</div>';
  $rows = array(
    'Client' => '<a href="' . esc_url(admin_url('admin.php?page=zj-submissions&view=' . $sub)) . '">#' . $sub . ' ' . esc_html(zjv_client_name($sub)) . '</a>',
    'Advisor' => esc_html(zjv_user_name(zjv_meta($vid, 'advisor'))),
    'Assigned' => esc_html(zjp_time((int) zjv_meta($vid, 'assigned_at'))),
    'Assigned visit type' => esc_html(zjv_label('type_short', zjv_meta($vid, 'assigned_type') ? zjv_meta($vid, 'assigned_type') : zjv_meta($vid, 'type'))),
    'City / area' => esc_html((string) zjv_meta($vid, 'city')),
    'Address' => nl2br(esc_html((string) zjv_meta($vid, 'address'))),
    'Head Office note' => nl2br(esc_html((string) zjv_meta($vid, 'note'))),
  );
  if ($r && !empty($r['submitted_at'])) {
    $g = isset($r['geo']) ? (array) $r['geo'] : array();
    $rows['Report submitted'] = esc_html(zjp_time($r['submitted_at']));
    $rows['Visit type (reported)'] = esc_html(zjv_label('type', $r['type']));
    if (zjv_meta($vid, 'assigned_type') && zjv_meta($vid, 'assigned_type') !== $r['type']) $rows['Visit type (reported)'] .= ' <strong style="color:#b32d2e">— differs from the assigned type; honorarium follows the reported type, please check</strong>';
    $rows['Residence &amp; family standing'] = esc_html(zjv_label('standing', $r['standing']));
    $rows['Package conversion'] = esc_html(zjv_label('conversion', $r['conversion'])) . ($r['package'] ? ' — <strong>' . esc_html($r['package']) . '</strong>' : '');
    $rows['Final recommendation'] = '<strong>' . esc_html(zjv_label('recommendation', $r['recommendation'])) . '</strong>';
    $rows['Notes'] = $r['notes'] !== '' ? nl2br(esc_html($r['notes'])) : '<em>—</em>';
    $rows['GPS location'] = !empty($g['shared']) ? '<a href="' . esc_url('https://www.google.com/maps?q=' . $g['lat'] . ',' . $g['lng']) . '" target="_blank" rel="noopener">' . esc_html($g['lat'] . ', ' . $g['lng']) . '</a>' . (isset($g['acc']) && $g['acc'] !== null ? ' (±' . (int) $g['acc'] . ' m)' : '') : '<em>Location not shared</em>';
    if (zjv_audio_path($vid)) {
      $src = wp_nonce_url(admin_url('admin-post.php?action=zjv_audio&id=' . $vid), 'zjv_audio_' . $vid);
      $rows['Voice feedback'] = '<audio controls preload="metadata" src="' . esc_url($src) . '" style="width:100%;max-width:420px"></audio> <a href="' . esc_url($src) . '">Download</a>';
    } else { $rows['Voice feedback'] = '<em>No voice note</em>'; }
    $rows['Honorarium'] = esc_html(zjv_pkr(zjv_meta($vid, 'honorarium'))) . ($st === 'paid' ? ' — paid ' . esc_html(zjp_time((int) zjv_meta($vid, 'paid_at'))) : '');
  }
  $h .= '<table class="widefat striped" style="margin-top:10px;border:0">';
  foreach ($rows as $k => $v) $h .= '<tr><th style="width:210px;font-weight:600">' . $k . '</th><td>' . $v . '</td></tr>';
  $h .= '</table><p style="margin:10px 0 0">';
  if ($st === 'submitted') $h .= '<a class="button button-primary" href="' . esc_url(wp_nonce_url(admin_url('admin-post.php?action=zjv_paid&id=' . $vid), 'zjv_paid_' . $vid)) . '">Mark honorarium as Paid</a> ';
  $h .= '<a class="button" href="' . esc_url(admin_url('admin.php?page=zj-advisor-reports&visit=' . $vid)) . '">Open</a> ';
  $h .= '<a href="' . esc_url(wp_nonce_url(admin_url('admin-post.php?action=zjv_delete&id=' . $vid), 'zjv_delete_' . $vid)) . '" style="color:#b32d2e;margin-left:8px" onclick="return confirm(\'Delete this visit and its report/voice note?\')">Delete visit</a></p></div>';
  return $h;
}

function zjv_sub_panel($sub) {
  echo '<h2 style="margin-top:28px">Advisor visits &amp; verification reports</h2>';
  if (!empty($_GET['zjv_assigned'])) echo '<div class="notice notice-success"><p>Visit assigned.</p></div>';
  if (!empty($_GET['zjv_err'])) echo '<div class="notice notice-error"><p>Could not assign — choose an advisor and visit type.</p></div>';
  $vs = zjv_visits(array('sub' => $sub));
  if (!$vs) echo '<p style="color:#666">No visits yet for this client.</p>';
  foreach ($vs as $v) { echo zjv_visit_html($v->ID); if (zjv_meta($v->ID, 'unread')) delete_post_meta($v->ID, '_zjv_unread'); }
  echo '<h3>Assign a visit</h3>';
  zjv_assign_form($sub);
}

function zjv_reports_page() {
  if (!current_user_can('manage_options')) wp_die('Not allowed');
  echo '<div class="wrap">';
  $vid = isset($_GET['visit']) ? absint($_GET['visit']) : 0;
  if ($vid && get_post_type($vid) === 'zj_visit') {
    echo '<h1 class="wp-heading-inline">Advisor Visit #' . $vid . '</h1> <a class="page-title-action" href="' . esc_url(admin_url('admin.php?page=zj-advisor-reports')) . '">Back to list</a><hr class="wp-header-end">';
    echo zjv_visit_html($vid);
    delete_post_meta($vid, '_zjv_unread');
    echo '</div>'; return;
  }
  echo '<h1 class="wp-heading-inline">Advisor Reports</h1><hr class="wp-header-end">';
  if (!empty($_GET['zjv_assigned'])) echo '<div class="notice notice-success"><p>Visit assigned.</p></div>';
  if (!empty($_GET['zjv_err'])) echo '<div class="notice notice-error"><p>Could not assign — choose a client, an advisor and a visit type.</p></div>';
  if (!empty($_GET['deleted'])) echo '<div class="notice notice-success"><p>Visit deleted.</p></div>';
  $fa = !empty($_GET['advisor']) ? absint($_GET['advisor']) : '';
  $fs = isset($_GET['status']) ? sanitize_key($_GET['status']) : '';
  $fr = isset($_GET['rec']) ? sanitize_key($_GET['rec']) : '';
  $ft = isset($_GET['vtype']) ? sanitize_key($_GET['vtype']) : '';
  $fu = !empty($_GET['unread']) ? '1' : '';
  $sel = function ($name, $opts, $cur, $all) { $o = '<select name="' . esc_attr($name) . '"><option value="">' . esc_html($all) . '</option>'; foreach ($opts as $k => $l) $o .= '<option value="' . esc_attr($k) . '"' . selected((string) $cur, (string) $k, false) . '>' . esc_html($l) . '</option>'; return $o . '</select> '; };
  $advs = array(); foreach (zjv_advisors() as $a) $advs[$a->ID] = $a->display_name;
  echo '<form method="get" style="margin:12px 0"><input type="hidden" name="page" value="zj-advisor-reports">';
  echo $sel('advisor', $advs, $fa, 'All advisors') . $sel('status', zjv_labels('status'), $fs, 'All payout statuses') . $sel('rec', zjv_labels('recommendation'), $fr, 'All recommendations') . $sel('vtype', zjv_labels('type_short'), $ft, 'All visit types');
  echo '<label style="margin-right:8px"><input type="checkbox" name="unread" value="1"' . checked($fu, '1', false) . '> New only</label><button class="button">Filter</button> <a href="' . esc_url(admin_url('admin.php?page=zj-advisor-reports')) . '">Reset</a></form>';
  $vs = zjv_visits(array('advisor' => $fa, 'status' => $fs, 'rec' => $fr, 'type' => $ft, 'unread' => $fu));
  $tot = 0; foreach ($vs as $v) if (zjv_meta($v->ID, 'status') === 'submitted') $tot += (int) zjv_meta($v->ID, 'honorarium');
  echo '<p>' . count($vs) . ' visit(s). Ready for payout in this view: <strong>' . esc_html(zjv_pkr($tot)) . '</strong></p>';
  echo '<table class="widefat striped"><thead><tr><th>Date</th><th>Advisor</th><th>Client</th><th>Visit type</th><th>Recommendation</th><th>Voice</th><th>Payout status</th><th>Honorarium</th><th></th></tr></thead><tbody>';
  if (!$vs) echo '<tr><td colspan="9">No visits match.</td></tr>';
  foreach ($vs as $v) {
    $id = $v->ID; $r = (array) zjv_meta($id, 'report'); $st = zjv_meta($id, 'status'); $sub = (int) zjv_meta($id, 'sub'); $new = zjv_meta($id, 'unread');
    $date = !empty($r['submitted_at']) ? zjp_time($r['submitted_at']) : 'Assigned ' . zjp_time((int) zjv_meta($id, 'assigned_at'));
    echo '<tr' . ($new ? ' style="font-weight:600"' : '') . '><td>' . esc_html($date) . ($new ? ' <span class="awaiting-mod" style="background:#d63638;color:#fff;border-radius:9px;padding:0 6px;font-size:11px">New</span>' : '') . '</td>';
    echo '<td>' . esc_html(zjv_user_name(zjv_meta($id, 'advisor'))) . '</td>';
    echo '<td><a href="' . esc_url(admin_url('admin.php?page=zj-submissions&view=' . $sub)) . '">#' . $sub . ' ' . esc_html(zjv_client_name($sub)) . '</a></td>';
    echo '<td>' . esc_html(zjv_label('type_short', zjv_meta($id, 'type'))) . '</td>';
    echo '<td>' . (!empty($r['recommendation']) ? esc_html(zjv_label('recommendation', $r['recommendation'])) : '—') . '</td>';
    echo '<td>' . (zjv_audio_path($id) ? '&#127908; Yes' : '—') . '</td>';
    echo '<td>' . zjv_status_badge($st) . '</td><td>' . esc_html(zjv_pkr(zjv_meta($id, 'honorarium'))) . '</td>';
    echo '<td style="white-space:nowrap"><a class="button button-small" href="' . esc_url(admin_url('admin.php?page=zj-advisor-reports&visit=' . $id)) . '">View</a>';
    if ($st === 'submitted') echo ' <a class="button button-small button-primary" href="' . esc_url(wp_nonce_url(admin_url('admin-post.php?action=zjv_paid&id=' . $id), 'zjv_paid_' . $id)) . '">Mark Paid</a>';
    echo '</td></tr>';
  }
  echo '</tbody></table>';
  echo '<h2 style="margin-top:30px">Assign a new visit</h2>';
  zjv_assign_form(0);
  echo '</div>';
}


/* ---------- Event promo popup: Gulshan Ravi, 27 December 2026 ---------- */
/* Shows once per browser session on the public site so ad traffic landing on
   zoujj.com sees the event and a single button straight to the event page. */
add_action('wp_footer', function () {
  if (is_admin()) return;
  // Hidden until the event popup is explicitly enabled again in WordPress options.
  if (get_option('zj_event_popup_enabled', '0') !== '1') return;
  $cta = 'https://app.zoujj.com/events/gulshan-ravi-27-dec';
  ?>
  <style id="zjep-css">
    #zj-event-pop{position:fixed;inset:0;z-index:999999;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(20,8,8,.62);backdrop-filter:blur(3px)}
    #zj-event-pop.is-open{display:flex}
    #zj-event-pop .zjep__card{position:relative;width:min(460px,100%);max-height:92vh;overflow:auto;background:#fffaf7;border-radius:22px;padding:28px 26px 24px;box-shadow:0 30px 80px rgba(20,5,5,.45);border:1px solid #ead9d4;text-align:center;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#231a1a}
    #zj-event-pop .zjep__close{position:absolute;top:10px;right:12px;width:36px;height:36px;border:none;background:transparent;font-size:26px;line-height:1;color:#7a6a6a;cursor:pointer;border-radius:50%}
    #zj-event-pop .zjep__close:hover{background:#f1e4e0;color:#440D10}
    #zj-event-pop .zjep__tag{display:inline-block;font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#8c2440;background:#f7e9e6;border-radius:999px;padding:5px 12px;margin-bottom:10px}
    #zj-event-pop h2{margin:0 0 6px;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:26px;line-height:1.2;color:#440D10}
    #zj-event-pop .zjep__sub{margin:0 0 14px;font-size:13.5px;color:#6b5f5f}
    #zj-event-pop .zjep__facts{list-style:none;margin:0 0 16px;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left}
    #zj-event-pop .zjep__facts li{background:#fff;border:1px solid #eddfda;border-radius:12px;padding:9px 11px;font-size:13px;line-height:1.35}
    #zj-event-pop .zjep__facts li b{display:block;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#9a8a88;font-weight:600;margin-bottom:2px}
    #zj-event-pop .zjep__cta{display:block;width:100%;padding:15px 20px;border-radius:999px;background:#440D10;color:#fff !important;font-weight:700;font-size:15.5px;text-decoration:none;box-shadow:0 10px 24px rgba(68,13,16,.28)}
    #zj-event-pop .zjep__cta:hover{background:#5a1419}
    #zj-event-pop .zjep__note{margin:10px 0 0;font-size:12px;color:#8a7a7a}
    @media (max-width:420px){#zj-event-pop .zjep__facts{grid-template-columns:1fr}#zj-event-pop h2{font-size:22px}#zj-event-pop .zjep__card{padding:24px 18px 20px}}
  </style>
  <div id="zj-event-pop" aria-hidden="true">
    <div class="zjep__card" role="dialog" aria-modal="true" aria-labelledby="zjep-title">
      <button type="button" class="zjep__close" aria-label="Close">&times;</button>
      <span class="zjep__tag">Zoujj Event &middot; Lahore</span>
      <h2 id="zjep-title">Zoujj Matchmaking Event, Gulshan Ravi</h2>
      <p class="zjep__sub">A respectful gathering for serious marriage proposals. Families are welcome.</p>
      <ul class="zjep__facts">
        <li><b>Date</b> Sunday, 27 December 2026</li>
        <li><b>Time</b> 12:00 Noon to 3:00 PM</li>
        <li><b>Venue</b> Gulshan Ravi, Lahore</li>
        <li><b>Entry</b> Rs 500 per person</li>
      </ul>
      <a class="zjep__cta" href="<?php echo esc_url($cta); ?>">Register for this event</a>
      <p class="zjep__note">Registering takes a minute. After the event you will see and connect only with people who attended.</p>
    </div>
  </div>
  <script>
  (function () {
    var KEY = 'zjep_seen_v1';
    try { if (sessionStorage.getItem(KEY) === '1') return; } catch (e) {}
    var el = document.getElementById('zj-event-pop');
    if (!el) return;
    function open() {
      el.classList.add('is-open');
      el.setAttribute('aria-hidden', 'false');
      document.documentElement.style.overflow = 'hidden';
    }
    function close() {
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
      document.documentElement.style.overflow = '';
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    }
    setTimeout(open, 700);
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    var x = el.querySelector('.zjep__close');
    if (x) x.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  })();
  </script>
  <?php
}, 99);
