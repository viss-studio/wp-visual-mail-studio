=== Dimabozz Visual Email Workflows ===
Contributors: dimabozz
Tags: email, newsletter, automation, email editor, woocommerce
Requires at least: 6.2
Requires PHP: 7.4
Tested up to: 7.2
Stable tag: 1.8.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Build email workflows on a visual canvas and edit messages with a block-based email builder.

== Description ==
Build workflows with triggers, emails, delays, and conditions. Use the included QuantumPlay newsletter or save your own layout. The editor follows your WordPress profile language. English is the source language. Available language packs are delivered by WordPress.org.

Email is sent through `wp_mail` using your site's configured mail transport. Campaign addresses and workflow data are processed on your site. If you configure an outbound webhook, event data is sent to the endpoint you choose. The demo images are included with the plugin and can be loaded from the sender's site when the recipient opens an email.

**Features:**

* Visual drag-and-drop workflow builder.
* Trigger emails on WordPress events, WooCommerce orders, and Contact Form 7 submissions.
* Block-based email editor with live preview.
* Built-in QuantumPlay newsletter template.

= QuantumPlay template and media =

The QuantumPlay email template and its bundled media are by Dmitriy Ryndin and are distributed under the GNU General Public License, version 2 or, at your option, any later version (GPL-2.0-or-later). See the included LICENSE file. This license does not grant rights to third-party trademarks.

= Source code and build instructions =

The complete, editable JSX, JavaScript and CSS sources are in `src/`. The HTML newsletter is in `templates/`. The esbuild configuration is `scripts/build.mjs`. From the plugin root, run `npm ci` and `npm run build` with Node.js 20 and npm. This regenerates `assets/app.js` and `assets/app.css`. If editing the HTML template, first regenerate its field index with `python3 scripts/index-templates.py`.

The workflow canvas uses React Flow (@xyflow/react, https://github.com/xyflow/xyflow). See THIRD-PARTY.txt for dependency versions, upstream sources and licenses. React and ReactDOM are supplied by WordPress. Project website: https://viss.su/.

== Installation ==

1. Install and activate the plugin from the Plugins screen.
2. Open the studio menu and create a workflow with an email step.
3. Edit the email and replace demo links and contact details before sending a test.

== Frequently Asked Questions ==

= Does this plugin require an external SMTP service? =
No, the plugin uses the standard WordPress `wp_mail()` function. It will work with whatever mail transport is already configured on your site (e.g., your host's default mailer or an SMTP plugin).

= Can I create my own email templates? =
Yes, you can build custom layouts in the block editor and save them as reusable templates.

== Screenshots ==
1. Visual workflow builder with triggers and delays.
2. Block-based email editor with QuantumPlay template.
3. Workflow execution log.

== Changelog ==

= 1.8.0 =
* New visual editor design (canvas, nodes, sidebar).
* Improved typography and color scheme.

= 1.7.8 =
* Adopt a distinctive plugin name and prefix; preserve access to pre-directory workflows and unsubscribe records.
* Provide formatted frontend sources and build instructions, and use WordPress language packs.

= 1.7.6 =
* Add an English interface and bundled Russian translations for the workflow editor and email builder.

= 1.7.4 =
* Use the React libraries supplied by WordPress.
* Prepare SQL identifiers and values.
* Update directory metadata.

= 1.7.3 =
* Replace the three previous demos with the editable QuantumPlay newsletter and local images.
