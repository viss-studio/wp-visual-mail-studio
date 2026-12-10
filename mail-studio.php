<?php
/**
 * Plugin Name:       Dimabozz Visual Email Workflows
 * Plugin URI:        https://viss.su/
 * Description:       Create email campaigns and automated sequences with a visual editor. Trigger emails from WordPress, WooCommerce, and Contact Form 7 events — no coding required.
 * Version:           1.8.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            Dmitriy Ryndin
 * Author URI:        https://github.com/Dmitry-420
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       dimabozz-visual-email-workflows
 */
defined("ABSPATH") || exit();
final class DBZEW_Studio
{
    const API = "dimabozz-visual-email-workflows/v1",
        TICK = "dbzew_tick";
    static $enqueue_reason = "";
    static function logline($flow, $job, $stage, $detail, $order = 0)
    {
        global $wpdb;
        $wpdb->insert($wpdb->prefix . self::key("trace"), [
            "ts" => time(),
            "flow_id" => (int) $flow,
            "job_id" => (int) $job,
            "order_id" => (int) $order,
            "stage" => $stage,
            "detail" => wp_html_excerpt(sanitize_text_field($detail), 420, "…")
        ]);
    }
    static function schedule()
    {
        if (!wp_next_scheduled(self::TICK)) {
            $r = wp_schedule_event(time(), "dbzew_min", self::TICK, [], true);
            if (is_wp_error($r)) {
                update_option(
                    self::key("sched_error"),
                    $r->get_error_code(),
                    false
                );
            } else {
                delete_option(self::key("sched_error"));
            }
        }
    }
    // Preserve pre-directory data in place. New sites use only the dbzew namespace.
    static function legacy()
    {
        return (bool) get_option("msf_schema", false);
    }
    static function key($suffix)
    {
        return (self::legacy() ? "msf_" : "dbzew_") . $suffix;
    }
    static function allow($kind, $ctx, $id)
    {
        $allow = self::legacy()
            ? apply_filters("msf_allow_enrollment", true, $kind, $ctx, $id)
            : true;
        return apply_filters(
            "dbzew_allow_enrollment",
            $allow,
            $kind,
            $ctx,
            $id
        );
    }
    static function init()
    {
        add_action(
            "init",
            function () {
                if (get_option(self::key("schema")) !== "1.7.1") {
                    self::install();
                } else {
                    self::schedule();
                }
            },
            5
        );
        add_action("init", function () {
            register_post_type(self::key("flow"), [
                "public" => false,
                "show_ui" => false,
                "supports" => ["title"]
            ]);
        });
        add_filter("cron_schedules", function ($s) {
            $s["dbzew_min"] = [
                "interval" => 60,
                "display" => __(
                    "Dimabozz Visual Email Workflows",
                    "dimabozz-visual-email-workflows"
                )
            ];
            return $s;
        });
        add_action(self::TICK, [__CLASS__, "work"]);
        add_action("rest_api_init", [__CLASS__, "routes"]);
        add_action(
            "admin_menu",
            function () {
                $h = add_menu_page(
                    __(
                        "Dimabozz Visual Email Workflows",
                        "dimabozz-visual-email-workflows"
                    ),
                    __(
                        "Dimabozz Visual Email Workflows",
                        "dimabozz-visual-email-workflows"
                    ),
                    "manage_options",
                    "dbzew",
                    function () {
                        echo '<div class="wrap" id="dbzew-root">' .
                            esc_html__(
                                "Loading…",
                                "dimabozz-visual-email-workflows"
                            ) .
                            "</div>";
                    }
                );
                if (!$h) {
                    return;
                }
                add_action("load-" . $h, function () {
                    add_action("admin_enqueue_scripts", function () {
                        wp_enqueue_media();
                        wp_enqueue_style(
                            "dbzew",
                            plugins_url("assets/app.css", __FILE__),
                            [],
                            "1.8.0"
                        );
                        $deps = [
                            "react",
                            "react-dom",
                            "wp-i18n",
                            "wp-escape-html"
                        ];
                        if (wp_script_is("react-jsx-runtime", "registered")) {
                            $deps[] = "react-jsx-runtime";
                        }
                        wp_enqueue_script(
                            "dbzew",
                            plugins_url("assets/app.js", __FILE__),
                            $deps,
                            "1.8.0",
                            true
                        );
                        wp_set_script_translations(
                            "dbzew",
                            "dimabozz-visual-email-workflows"
                        );
                        wp_localize_script("dbzew", "DBZEW", [
                            "url" => rest_url(self::API . "/"),
                            "nonce" => wp_create_nonce("wp_rest"),
                            "locale" => determine_locale(),
                            "timezone" => wp_timezone_string(),
                            "images" => plugins_url(
                                "assets/templates/",
                                __FILE__
                            ),
                            "home" => home_url("/"),
                            "site" => get_bloginfo("name")
                        ]);
                    });
                });
            },
            20
        );
        add_action(
            "user_register",
            function ($id) {
                $u = get_userdata($id);
                if ($u) {
                    self::event(
                        "register",
                        [
                            "email" => $u->user_email,
                            "name" => $u->display_name,
                            "user_id" => (string) $u->ID,
                            "role" => implode(",", $u->roles)
                        ],
                        "u" . $id
                    );
                }
            },
            20
        );
        add_action("plugins_loaded", function () {
            if (function_exists("wc_get_order")) {
                add_action("woocommerce_checkout_order_processed", function (
                    $id
                ) {
                    self::order(wc_get_order($id));
                });
                add_action("woocommerce_store_api_checkout_order_processed", [
                    __CLASS__,
                    "order"
                ]);
                add_action(
                    "woocommerce_order_status_changed",
                    function ($id, $from, $to, $o) {
                        self::order(
                            $o,
                            "status",
                            wp_generate_uuid4(),
                            $from,
                            $to
                        );
                    },
                    10,
                    4
                );
            }
            if (
                class_exists("WPCF7_Submission") &&
                class_exists("WPCF7_ContactForm")
            ) {
                add_action("wpcf7_mail_sent", function ($f) {
                    $s = WPCF7_Submission::get_instance();
                    if (!$s) {
                        return;
                    }
                    $posted = $s->get_posted_data();
                    $ctx = self::cf7_context($f, $posted);
                    if ($ctx) {
                        self::event("cf7", $ctx, wp_generate_uuid4());
                    }
                });
            }
        });
        foreach (
            [
                "admin_post_msf_unsub",
                "admin_post_nopriv_msf_unsub",
                "admin_post_dbzew_unsub",
                "admin_post_nopriv_dbzew_unsub"
            ]
            as $hook
        ) {
            add_action($hook, [__CLASS__, "unsubscribe"]);
        }
    }
    static function install()
    {
        global $wpdb;
        $storage_prefix = $wpdb->prefix . self::key("");
        require_once ABSPATH . "wp-admin/includes/upgrade.php";
        $c = $wpdb->get_charset_collate();
        dbDelta("CREATE TABLE {$storage_prefix}jobs (
 id bigint unsigned NOT NULL AUTO_INCREMENT,
 flow_id bigint unsigned NOT NULL,
 campaign_id bigint unsigned NOT NULL DEFAULT 0,
 event_key char(64) NOT NULL,
 payload longtext NOT NULL,
 graph longtext NOT NULL,
 node varchar(64) NOT NULL,
 due bigint NOT NULL,
 state varchar(16) NOT NULL,
 attempts int NOT NULL DEFAULT 0,
 note text NOT NULL,
 PRIMARY KEY  (id),
 UNIQUE KEY idem (event_key),
 KEY ready (state,due),
 KEY flow_id (flow_id),
 KEY campaign_id (campaign_id,state)
 ) $c;");
        dbDelta("CREATE TABLE {$storage_prefix}stop (
 addr char(64) NOT NULL,
 PRIMARY KEY  (addr)
 ) $c;");
        dbDelta("CREATE TABLE {$storage_prefix}trace (
 id bigint unsigned NOT NULL AUTO_INCREMENT,
 ts bigint NOT NULL,
 flow_id bigint unsigned NOT NULL,
 job_id bigint unsigned NOT NULL,
 order_id bigint unsigned NOT NULL,
 stage varchar(32) NOT NULL,
 detail text NOT NULL,
 PRIMARY KEY  (id),
 KEY flow_id (flow_id,id),
 KEY ts (ts)
 ) $c;");
        dbDelta("CREATE TABLE {$storage_prefix}campaigns (
 id bigint unsigned NOT NULL AUTO_INCREMENT,
 flow_id bigint unsigned NOT NULL,
 batch_key varchar(64) NOT NULL,
 graph longtext NOT NULL,
 start_node varchar(64) NOT NULL,
 state varchar(16) NOT NULL,
 interval_sec int unsigned NOT NULL,
 next_at bigint NOT NULL DEFAULT 0,
 created bigint NOT NULL,
 PRIMARY KEY  (id),
 UNIQUE KEY batch_key (batch_key),
 KEY flow_id (flow_id)
 ) $c;");
        if (
            $wpdb->get_var(
                $wpdb->prepare(
                    "SHOW TABLES LIKE %s",
                    $wpdb->esc_like($wpdb->prefix . self::key("trace"))
                )
            ) ===
            $wpdb->prefix . self::key("trace")
        ) {
            update_option(self::key("schema"), "1.7.1", false);
        }
        self::schedule();
    }
    static function cf7_context($form, $posted)
    {
        $ctx = ["form_id" => (string) $form->id()];
        $fields = [];
        foreach ((array) $posted as $key => $value) {
            if (strpos((string) $key, "_wpcf7") === 0 || $key === "_wpnonce") {
                continue;
            }
            $safe = sanitize_key($key);
            if (!$safe) {
                continue;
            }
            $vals = is_array($value)
                ? array_map(function ($v) {
                    return sanitize_text_field((string) $v);
                }, $value)
                : [sanitize_text_field((string) $value)];
            $vals = array_values(
                array_filter($vals, function ($v) {
                    return $v !== "";
                })
            );
            $value = count($vals) > 1 ? implode(", ", $vals) : $vals[0] ?? "";
            $fields[$safe] = $value;
        }
        // Resolve the recipient from any CF7 email field, without assuming a field name.
        foreach ($form->scan_form_tags(["basetype" => "email"]) as $tag) {
            $email = $fields[sanitize_key($tag->name)] ?? "";
            if (is_email($email)) {
                $ctx["email"] = $email;
                break;
            }
        }
        if (empty($ctx["email"])) {
            return null;
        }
        $ctx["name"] = "";
        foreach ($form->scan_form_tags() as $tag) {
            if (
                in_array($tag->basetype, ["text", "textarea"], true) &&
                preg_match("/name|fio|full.?name/i", $tag->name)
            ) {
                $ctx["name"] = $fields[sanitize_key($tag->name)] ?? "";
                if ($ctx["name"] !== "") {
                    break;
                }
            }
        }
        $ctx["cf7_fields"] = $fields;
        foreach ($fields as $key => $value) {
            $ctx["cf7_" . $key] = $value;
        }
        return $ctx;
    }
    static function cf7_fields($id)
    {
        if (!class_exists("WPCF7_ContactForm")) {
            return [];
        }
        $form = WPCF7_ContactForm::get_instance(absint($id));
        if (!$form) {
            return [];
        }
        $out = [];
        foreach ($form->scan_form_tags() as $tag) {
            if (
                empty($tag->name) ||
                in_array($tag->basetype, ["submit", "captcha", "quiz"], true)
            ) {
                continue;
            }
            $key = sanitize_key($tag->name);
            if (!$key || isset($out[$key])) {
                continue;
            }
            $out[$key] = [
                "key" => $key,
                "label" => $tag->name,
                "type" => $tag->basetype,
                "token" => "cf7_" . $key
            ];
        }
        return array_values($out);
    }
    static function catalog()
    {
        $cf =
            class_exists("WPCF7_ContactForm") &&
            post_type_exists("wpcf7_contact_form");
        $woo = function_exists("wc_get_order_statuses");
        $forms = [];
        $roles = [];
        $states = [];
        if ($cf) {
            foreach (
                get_posts([
                    "post_type" => "wpcf7_contact_form",
                    "post_status" => "publish",
                    "numberposts" => -1,
                    "orderby" => ["title" => "ASC", "ID" => "ASC"],
                    "suppress_filters" => false
                ])
                as $p
            ) {
                $forms[] = [
                    "value" => (string) $p->ID,
                    "label" =>
                        $p->post_title ?:
                        __("Untitled", "dimabozz-visual-email-workflows")
                ];
            };
        }
        foreach (wp_roles()->get_names() as $v => $n) {
            $roles[] = [
                "value" => (string) $v,
                "label" => translate_user_role($n)
            ];
        }
        if ($woo) {
            foreach (wc_get_order_statuses() as $v => $n) {
                $states[] = [
                    "value" => preg_replace("/^wc-/", "", $v),
                    "label" => $n
                ];
            };
        }
        return [
            "forms" => $forms,
            "roles" => $roles,
            "statuses" => $states,
            "cf7" => $cf,
            "woo" => $woo
        ];
    }
    static function graph($id)
    {
        return json_decode(
            get_post_meta($id, "_" . self::key("graph"), true),
            true
        );
    }
    static function flows($active = false)
    {
        return get_posts([
            "post_type" => self::key("flow"),
            "post_status" => $active ? "publish" : ["draft", "publish"],
            "numberposts" => -1,
            "orderby" => "ID",
            "order" => "DESC"
        ]);
    }
    static function order($o, $event = "order", $key = "", $from = "", $to = "")
    {
        if ($o) {
            self::event(
                $event,
                [
                    "email" => $o->get_billing_email(),
                    "name" => $o->get_billing_first_name(),
                    "user_id" => (string) $o->get_customer_id(),
                    "order_id" => (string) $o->get_id(),
                    "total" => $o->get_total(),
                    "from_status" => preg_replace("/^wc-/", "", $from),
                    "status" => preg_replace(
                        "/^wc-/",
                        "",
                        $to ?: $o->get_status()
                    )
                ],
                $key ?: "o" . $o->get_id()
            );
        }
    }
    static function event($kind, $ctx, $key)
    {
        $oid = $ctx["order_id"] ?? 0;
        $info =
            $kind .
            ($oid
                ? " · " . ($ctx["from_status"] ?: "—") . " → " . $ctx["status"]
                : "");
        self::logline(
            0,
            0,
            "event",
            __("Event received: ", "dimabozz-visual-email-workflows") . $info,
            $oid
        );
        if (!is_email($ctx["email"] ?? "")) {
            self::logline(
                0,
                0,
                "skipped",
                __(
                    "Invalid recipient email address",
                    "dimabozz-visual-email-workflows"
                ),
                $oid
            );
            return;
        }
        foreach (self::flows(true) as $p) {
            $g = self::graph($p->ID);
            foreach ($g["nodes"] ?? [] as $n) {
                if ($n["type"] !== "trigger" || $n["data"]["event"] !== $kind) {
                    continue;
                }
                $v = (string) ($n["data"]["filter"] ?? "");
                $actual =
                    $kind === "register"
                        ? explode(",", $ctx["role"] ?? "")
                        : [$ctx[$kind === "cf7" ? "form_id" : "status"] ?? ""];
                if (
                    in_array(
                        $kind,
                        ["cf7", "register", "order", "status"],
                        true
                    ) &&
                    $v !== "" &&
                    !in_array($v, $actual, true)
                ) {
                    self::logline(
                        $p->ID,
                        0,
                        "filter",
                        __(
                            "Skipped: expected ",
                            "dimabozz-visual-email-workflows"
                        ) .
                            $v .
                            __(
                                ", received ",
                                "dimabozz-visual-email-workflows"
                            ) .
                            ($kind === "register"
                                ? implode(",", $actual)
                                : implode(",", $actual)),
                        $oid
                    );
                    break;
                }
                self::logline(
                    $p->ID,
                    0,
                    "match",
                    __("Trigger matched: ", "dimabozz-visual-email-workflows") .
                        $info,
                    $oid
                );
                if (self::allow($kind, $ctx, $p->ID)) {
                    self::enqueue($p->ID, $g, $n["id"], $ctx, $key);
                } else {
                    self::logline(
                        $p->ID,
                        0,
                        "skipped",
                        __(
                            "Run blocked by the dbzew_allow_enrollment filter",
                            "dimabozz-visual-email-workflows"
                        ),
                        $oid
                    );
                }
                break;
            }
        }
    }
    // A job is one participation, including waiting, stopped and failed jobs.
    static function enqueue($id, $g, $node, $ctx, $key, $campaign_id = 0)
    {
        global $wpdb;
        self::$enqueue_reason = "error";
        $ctx["email"] = strtolower(trim((string) ($ctx["email"] ?? "")));
        $uid = (int) ($ctx["user_id"] ?? 0);
        if (!$uid) {
            $u = get_user_by("email", $ctx["email"]);
            $uid = $u ? (int) $u->ID : 0;
        }
        if ($uid) {
            $ctx["_msf_user_id"] = $uid;
        }
        $start = null;
        foreach ($g["nodes"] ?? [] as $n) {
            if (
                ($n["id"] ?? "") === $node &&
                ($n["type"] ?? "") === "trigger"
            ) {
                $start = $n;
                break;
            }
        }
        $raw = $start["data"]["user_limit"] ?? "";
        $limit = $raw === "" || $raw === null ? 0 : (int) $raw;
        if ($limit <= 0) {
            return self::enqueue_unlimited(
                $id,
                $g,
                $node,
                $ctx,
                $key,
                $campaign_id
            );
        }
        // Serialize all limited admissions for this flow. A DB lock failure denies the start.
        $lock =
            "dbzew_" . substr(hash("sha256", $wpdb->prefix . "|" . $id), 0, 56);
        if (
            (string) $wpdb->get_var(
                $wpdb->prepare("SELECT GET_LOCK(%s, %d)", $lock, 5)
            ) !== "1"
        ) {
            self::logline(
                $id,
                0,
                "limit_error",
                __(
                    "Could not check the limit: database lock unavailable. Run blocked.",
                    "dimabozz-visual-email-workflows"
                ),
                $ctx["order_id"] ?? 0
            );
            return false;
        }
        try {
            $table = $wpdb->prefix . self::key("jobs");
            $email = $ctx["email"];
            $emails = [$email];
            if ($uid) {
                $u = get_userdata($uid);
                if ($u && is_email($u->user_email)) {
                    $emails[] = strtolower(trim($u->user_email));
                }
            }
            $emails = array_unique($emails);
            $like_email = "%" . $wpdb->esc_like($email) . "%";
            if ($uid) {
                $other = end($emails);
                $rows = $wpdb->get_results(
                    $wpdb->prepare(
                        "SELECT payload FROM %i WHERE flow_id=%d AND (payload LIKE %s OR payload LIKE %s OR payload LIKE %s OR payload LIKE %s OR payload LIKE %s)",
                        $table,
                        $id,
                        $like_email,
                        "%" . $wpdb->esc_like($other) . "%",
                        "%" . $wpdb->esc_like('"user_id":"' . $uid . '"') . "%",
                        "%" . $wpdb->esc_like('"user_id":' . $uid) . "%",
                        "%" . $wpdb->esc_like('"_msf_user_id":' . $uid) . "%"
                    )
                );
            } else {
                $rows = $wpdb->get_results(
                    $wpdb->prepare(
                        "SELECT payload FROM %i WHERE flow_id=%d AND payload LIKE %s",
                        $table,
                        $id,
                        $like_email
                    )
                );
            }
            if ($wpdb->last_error || !is_array($rows)) {
                self::logline(
                    $id,
                    0,
                    "limit_error",
                    __(
                        "Could not read run history. Run blocked.",
                        "dimabozz-visual-email-workflows"
                    ),
                    $ctx["order_id"] ?? 0
                );
                return false;
            }
            $count = 0;
            foreach ($rows as $row) {
                $prev = json_decode($row->payload, true);
                if (!is_array($prev)) {
                    self::logline(
                        $id,
                        0,
                        "limit_error",
                        __(
                            "Run history is corrupt. Run blocked.",
                            "dimabozz-visual-email-workflows"
                        ),
                        $ctx["order_id"] ?? 0
                    );
                    return false;
                }
                $prev_uid =
                    (int) ($prev["_msf_user_id"] ?? ($prev["user_id"] ?? 0));
                $prev_email = strtolower(trim((string) ($prev["email"] ?? "")));
                if (
                    ($uid && $prev_uid === $uid) ||
                    in_array($prev_email, $emails, true)
                ) {
                    $count++;
                }
            }
            if ($count >= $limit) {
                self::$enqueue_reason = "limit";
                self::logline(
                    $id,
                    0,
                    "limit",
                    __(
                        "Per-user run limit reached: ",
                        "dimabozz-visual-email-workflows"
                    ) .
                        $count .
                        __(" of ", "dimabozz-visual-email-workflows") .
                        $limit,
                    $ctx["order_id"] ?? 0
                );
                return false;
            }
            return self::enqueue_unlimited(
                $id,
                $g,
                $node,
                $ctx,
                $key,
                $campaign_id
            );
        } finally {
            $wpdb->get_var($wpdb->prepare("SELECT RELEASE_LOCK(%s)", $lock));
        }
    }
    static function enqueue_unlimited(
        $id,
        $g,
        $node,
        $ctx,
        $key,
        $campaign_id = 0
    ) {
        global $wpdb;
        $ctx["email"] = strtolower(trim($ctx["email"]));
        $t = $wpdb->prefix . self::key("jobs");
        $hash = hash("sha256", $id . "|" . $key . "|" . $ctx["email"]);
        $oid = $ctx["order_id"] ?? 0;
        if (
            $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT id FROM %i WHERE event_key=%s",
                    $t,
                    $hash
                )
            )
        ) {
            self::logline(
                $id,
                0,
                "duplicate",
                __("Event already queued", "dimabozz-visual-email-workflows"),
                $oid
            );
            return false;
        }
        // Start the first delay at event time, without doing I/O or sending mail in checkout.
        $map = array_column($g["nodes"], null, "id");
        $next = [];
        foreach ($g["edges"] as $e) {
            if (($e["sourceHandle"] ?? "next") === "next") {
                $next[$e["source"]] = $e["target"];
            }
        }
        $now = time();
        $due = $now;
        $delay = false;
        $node = $next[$node] ?? $node;
        if (($map[$node]["type"] ?? "") === "delay" && isset($next[$node])) {
            $d = $map[$node]["data"];
            $due =
                $d["mode"] === "until"
                    ? max($now, self::dateval($d["at"]))
                    : $now + 60 * (int) $d["minutes"];
            $node = $next[$node];
            $delay = true;
        }
        $ok = $wpdb->insert($t, [
            "flow_id" => $id,
            "campaign_id" => $campaign_id,
            "event_key" => $hash,
            "payload" => wp_json_encode($ctx),
            "graph" => wp_json_encode($g),
            "node" => $node,
            "due" => $due,
            "state" => "waiting",
            "note" => $delay
                ? __("Waiting", "dimabozz-visual-email-workflows")
                : __("Queued", "dimabozz-visual-email-workflows")
        ]);
        $jid = $ok ? $wpdb->insert_id : 0;
        self::logline(
            $id,
            $jid,
            $ok ? "queued" : "db_error",
            $ok
                ? __("Run queued", "dimabozz-visual-email-workflows")
                : __("Could not queue run", "dimabozz-visual-email-workflows"),
            $oid
        );
        if ($ok && $delay) {
            self::logline(
                $id,
                $jid,
                "delay",
                __("Waiting until ", "dimabozz-visual-email-workflows") .
                    wp_date("d.m.Y H:i:s T", $due),
                $oid
            );
        }
        return (bool) $ok;
    }
    static function send($j, $ctx, $subject, $html)
    {
        $oid = $ctx["order_id"] ?? 0;
        $log = function ($s, $m) use ($j, $oid) {
            self::logline($j->flow_id, $j->id, $s, $m, $oid);
        };
        $log(
            "mail_call",
            __("Calling wp_mail()", "dimabozz-visual-email-workflows")
        );
        $fail = function ($e) use ($log) {
            $msg = preg_replace(
                "/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+/i",
                "[email]",
                wp_strip_all_tags($e->get_error_message())
            );
            $log("mail_error", "wp_mail_failed: " . $msg);
        };
        $short = function ($v) use ($log) {
            if ($v !== null) {
                $log(
                    "mail_intercept",
                    __(
                        "pre_wp_mail: a mail plugin intercepted delivery",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            return $v;
        };
        add_action("wp_mail_failed", $fail);
        add_filter("pre_wp_mail", $short, PHP_INT_MAX);
        try {
            $ok = wp_mail($ctx["email"], $subject, $html, [
                "Content-Type: text/html; charset=UTF-8"
            ]);
            $log(
                "mail_return",
                __("wp_mail() returned ", "dimabozz-visual-email-workflows") .
                    ($ok ? "true" : "false")
            );
            return $ok;
        } finally {
            remove_action("wp_mail_failed", $fail);
            remove_filter("pre_wp_mail", $short, PHP_INT_MAX);
        }
    }
    static function signature($e)
    {
        return hash_hmac("sha256", "msf-stop:" . $e, wp_salt("auth"));
    }
    static function unsubscribe()
    {
        global $wpdb;
        // Public email link: the HMAC below authenticates the request for logged-out recipients.
        // phpcs:disable WordPress.Security.NonceVerification.Recommended -- A logged-in nonce would invalidate public unsubscribe links.
        $e =
            isset($_GET["email"]) && is_string($_GET["email"])
                ? sanitize_email(wp_unslash($_GET["email"]))
                : "";
        $sig =
            isset($_GET["sig"]) && is_string($_GET["sig"])
                ? sanitize_text_field(wp_unslash($_GET["sig"]))
                : "";
        // phpcs:enable WordPress.Security.NonceVerification.Recommended
        if (!is_email($e) || !hash_equals(self::signature($e), $sig)) {
            wp_die(
                esc_html__("Invalid link.", "dimabozz-visual-email-workflows")
            );
        }
        nocache_headers();
        header("Content-Type: text/html; charset=UTF-8");
        header("Referrer-Policy: no-referrer");
        if (
            isset($_SERVER["REQUEST_METHOD"]) &&
            sanitize_text_field(wp_unslash($_SERVER["REQUEST_METHOD"])) ===
                "POST"
        ) {
            if (
                $wpdb->replace($wpdb->prefix . self::key("stop"), [
                    "addr" => hash("sha256", $e)
                ]) === false
            ) {
                wp_die(
                    esc_html__(
                        "Try again later.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            echo esc_html__(
                "You have been unsubscribed.",
                "dimabozz-visual-email-workflows"
            );
        } else {
            echo '<form method="post"><button>' .
                esc_html__(
                    "Confirm unsubscribe",
                    "dimabozz-visual-email-workflows"
                ) .
                "</button></form>";
        }
        exit();
    }
    static function render($s, $ctx, $html = false)
    {
        return preg_replace_callback(
            "/\{\{(name|email|order_id|total|status|role|form_id|unsubscribe_url|cf7_[a-zA-Z0-9_-]+)\}\}/",
            function ($m) use ($ctx, $html) {
                $v = (string) ($ctx[$m[1]] ?? "");
                return $html ? esc_html($v) : $v;
            },
            $s
        );
    }
    static function dateval($v)
    {
        $d = DateTimeImmutable::createFromFormat(
            "!Y-m-d\TH:i",
            $v,
            wp_timezone()
        );
        return $d && $d->format("Y-m-d\TH:i") === $v ? $d->getTimestamp() : 0;
    }
    static function work($scope = 0)
    {
        global $wpdb;
        $scope = absint($scope);
        $manual = !doing_action(self::TICK);
        update_option(
            $manual ? self::key("last_manual") : self::key("last_cron"),
            time(),
            false
        );
        $wpdb->query(
            $wpdb->prepare(
                "DELETE FROM %i WHERE ts<%d LIMIT 2000",
                $wpdb->prefix . self::key("trace"),
                time() - 7 * DAY_IN_SECONDS
            )
        );
        $t = $wpdb->prefix . self::key("jobs");
        $now = time();
        $wpdb->query(
            $wpdb->prepare(
                "UPDATE %i SET state='uncertain',note=%s WHERE state='working' AND due<%d",
                $t,
                __(
                    "Processing interrupted — check delivery",
                    "dimabozz-visual-email-workflows"
                ),
                $now - 600
            )
        );
        $wpdb->query(
            $wpdb->prepare(
                "DELETE FROM %i WHERE campaign_id=0 AND state IN ('done','failed','stopped','uncertain') AND due<%d LIMIT 200",
                $t,
                $now - 30 * DAY_IN_SECONDS
            )
        );
        $begin = microtime(true);
        $steps = 0;
        do {
            $ids = $wpdb->get_col(
                $wpdb->prepare(
                    "SELECT j.id FROM %i j JOIN %i p ON p.ID=j.flow_id LEFT JOIN %i c ON c.id=j.campaign_id WHERE (j.campaign_id=0 OR c.state='running') AND p.post_status='publish' AND j.state='waiting' AND j.due<=%d AND (%d=0 OR j.flow_id=%d) ORDER BY j.due,j.id LIMIT 25",
                    $t,
                    $wpdb->posts,
                    $wpdb->prefix . self::key("campaigns"),
                    time(),
                    $scope,
                    $scope
                )
            );
            if (!$ids) {
                break;
            }
            foreach ($ids as $id) {
                if (++$steps > 25 || microtime(true) - $begin > 18) {
                    break 2;
                }
                if (
                    1 !==
                    $wpdb->query(
                        $wpdb->prepare(
                            "UPDATE %i SET state='working',due=%d WHERE id=%d AND state='waiting' AND due<=%d",
                            $t,
                            time(),
                            $id,
                            time()
                        )
                    )
                ) {
                    continue;
                }
                $j = $wpdb->get_row(
                    $wpdb->prepare("SELECT * FROM %i WHERE id=%d", $t, $id)
                );
                if (!$j) {
                    continue;
                }
                try {
                    $ctx = json_decode($j->payload, true);
                    $g = json_decode($j->graph, true);
                    $n = array_column($g["nodes"], null, "id")[$j->node];
                    self::logline(
                        $j->flow_id,
                        $id,
                        "node",
                        __("Processing: ", "dimabozz-visual-email-workflows") .
                            $n["type"],
                        $ctx["order_id"] ?? 0
                    );
                    $d = $n["data"];
                    $branch = "next";
                    $wait = 0;
                    $note = $j->note;
                    if (
                        $wpdb->get_var(
                            $wpdb->prepare(
                                "SELECT addr FROM %i WHERE addr=%s",
                                $wpdb->prefix . self::key("stop"),
                                hash("sha256", $ctx["email"])
                            )
                        )
                    ) {
                        $out = [
                            "state" => "stopped",
                            "note" => __(
                                "Unsubscribe",
                                "dimabozz-visual-email-workflows"
                            ),
                            "due" => time()
                        ];
                    } else {
                        if ($wpdb->last_error) {
                            throw new Exception(
                                esc_html__(
                                    "Could not check subscription status",
                                    "dimabozz-visual-email-workflows"
                                )
                            );
                        }
                        switch ($n["type"]) {
                            case "trigger":
                                break;
                            default:
                                throw new Exception(
                                    esc_html__(
                                        "Unknown workflow block",
                                        "dimabozz-visual-email-workflows"
                                    )
                                );
                            case "email":
                                if ($j->campaign_id) {
                                    $c = $wpdb->prefix . self::key("campaigns");
                                    $now = time();
                                    $claimed = $wpdb->query(
                                        $wpdb->prepare(
                                            "UPDATE %i SET next_at=%d+interval_sec WHERE id=%d AND state='running' AND next_at<=%d",
                                            $c,
                                            $now,
                                            $j->campaign_id,
                                            $now
                                        )
                                    );
                                    if ($claimed !== 1) {
                                        $future = (int) $wpdb->get_var(
                                            $wpdb->prepare(
                                                "SELECT next_at FROM %i WHERE id=%d",
                                                $c,
                                                $j->campaign_id
                                            )
                                        );
                                        $wpdb->update(
                                            $t,
                                            [
                                                "state" => "waiting",
                                                "due" => max($now + 1, $future),
                                                "note" => __(
                                                    "Waiting for the campaign interval",
                                                    "dimabozz-visual-email-workflows"
                                                )
                                            ],
                                            ["id" => $id, "state" => "working"]
                                        );
                                        continue 2;
                                    }
                                }
                                $ctx["unsubscribe_url"] = add_query_arg(
                                    [
                                        "action" => "dbzew_unsub",
                                        "email" => $ctx["email"],
                                        "sig" => self::signature($ctx["email"])
                                    ],
                                    admin_url("admin-post.php")
                                );
                                $html = self::render($d["body"], $ctx, true);
                                if (
                                    strpos(
                                        $d["body"],
                                        "{{unsubscribe_url}}"
                                    ) === false
                                ) {
                                    $html .=
                                        '<p><a href="' .
                                        esc_url($ctx["unsubscribe_url"]) .
                                        '">' .
                                        esc_html__(
                                            "Unsubscribe from this list",
                                            "dimabozz-visual-email-workflows"
                                        ) .
                                        "</a></p>";
                                }
                                if (
                                    !self::send(
                                        $j,
                                        $ctx,
                                        sanitize_text_field(
                                            self::render($d["subject"], $ctx)
                                        ),
                                        $html
                                    )
                                ) {
                                    throw new Exception(
                                        esc_html__(
                                            "wp_mail failed",
                                            "dimabozz-visual-email-workflows"
                                        )
                                    );
                                }
                                $note = __(
                                    "Email accepted by wp_mail",
                                    "dimabozz-visual-email-workflows"
                                );
                                break;
                            case "delay":
                                $wait =
                                    $d["mode"] === "until"
                                        ? max(
                                            0,
                                            self::dateval($d["at"]) - time()
                                        )
                                        : 60 * (int) $d["minutes"];
                                $note = __(
                                    "Delay",
                                    "dimabozz-visual-email-workflows"
                                );
                                break;
                            case "condition":
                                $a = (string) ($ctx[$d["field"]] ?? "");
                                $b = (string) $d["value"];
                                $yes =
                                    $d["op"] === "lt"
                                        ? is_numeric($a) &&
                                            is_numeric($b) &&
                                            (float) $a < (float) $b
                                        : ($d["op"] === "gt"
                                            ? is_numeric($a) &&
                                                is_numeric($b) &&
                                                (float) $a > (float) $b
                                            : ($d["op"] === "contains"
                                                ? strpos($a, $b) !== false
                                                : $a === $b));
                                $branch = $yes ? "yes" : "no";
                                $note =
                                    __(
                                        "Condition: ",
                                        "dimabozz-visual-email-workflows"
                                    ) . $branch;
                                break;
                            case "webhook":
                                $r = wp_safe_remote_post($d["url"], [
                                    "redirection" => 0,
                                    "timeout" => 7,
                                    "limit_response_size" => 1024,
                                    "headers" => [
                                        "Content-Type" => "application/json",
                                        "Idempotency-Key" =>
                                            $j->event_key . "-" . $j->node
                                    ],
                                    "body" => wp_json_encode($ctx)
                                ]);
                                $code = wp_remote_retrieve_response_code($r);
                                if (
                                    is_wp_error($r) ||
                                    $code < 200 ||
                                    $code >= 300
                                ) {
                                    throw new Exception(
                                        esc_html__(
                                            "Webhook failed: ",
                                            "dimabozz-visual-email-workflows"
                                        ) .
                                            (is_wp_error($r)
                                                ? $r->get_error_code()
                                                : $code)
                                    );
                                }
                                $note =
                                    __(
                                        "Webhook: ",
                                        "dimabozz-visual-email-workflows"
                                    ) . $code;
                                break;
                        }
                        $next = "";
                        foreach ($g["edges"] as $e) {
                            if (
                                $e["source"] === $j->node &&
                                ($e["sourceHandle"] ?? "next") === $branch
                            ) {
                                $next = $e["target"];
                                break;
                            }
                        }
                        $out = [
                            "state" => $next ? "waiting" : "done",
                            "node" => $next ?: $j->node,
                            "due" => time() + $wait,
                            "attempts" => 0,
                            "note" => $note,
                            "payload" => wp_json_encode($ctx)
                        ];
                    }
                } catch (Throwable $e) {
                    if ($j->campaign_id) {
                        $wpdb->update(
                            $wpdb->prefix . self::key("campaigns"),
                            ["state" => "paused"],
                            ["id" => $j->campaign_id, "state" => "running"]
                        );
                        self::logline(
                            $j->flow_id,
                            $id,
                            "campaign_pause",
                            __(
                                "Campaign paused after an error",
                                "dimabozz-visual-email-workflows"
                            )
                        );
                    }
                    $a = $j->attempts + 1;
                    $out = [
                        "state" => $a < 3 ? "waiting" : "failed",
                        "attempts" => $a,
                        "due" => time() + 60 * $a,
                        "note" => substr($e->getMessage(), 0, 180)
                    ];
                }
                if (
                    $wpdb->update($t, $out, [
                        "id" => $id,
                        "state" => "working"
                    ]) === 1
                ) {
                    self::logline(
                        $j->flow_id,
                        $id,
                        $out["state"],
                        $out["note"] .
                            ($out["state"] === "waiting"
                                ? __(
                                        " · next step: ",
                                        "dimabozz-visual-email-workflows"
                                    ) . wp_date("d.m.Y H:i:s T", $out["due"])
                                : ""),
                        $ctx["order_id"] ?? 0
                    );
                } else {
                    self::logline(
                        $j->flow_id,
                        $id,
                        "db_error",
                        __(
                            "Could not save the step result",
                            "dimabozz-visual-email-workflows"
                        ),
                        $ctx["order_id"] ?? 0
                    );
                }
            }
        } while ($steps < 25 && microtime(true) - $begin < 18);
    }
    static function check($g, $live)
    {
        if (
            !is_array($g["nodes"] ?? null) ||
            !is_array($g["edges"] ?? null) ||
            count($g["nodes"]) > 100 ||
            strlen(wp_json_encode($g)) > 600000
        ) {
            throw new Exception(
                esc_html__(
                    "Workflow is corrupt or too large.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
        $nodes = [];
        $links = [];
        $starts = [];
        $cat = $live ? self::catalog() : [];
        foreach ($g["nodes"] as $n) {
            $id = $n["id"] ?? "";
            $k = $n["type"] ?? "";
            $d = $n["data"] ?? null;
            if (
                !preg_match('/^[a-zA-Z][a-zA-Z0-9_-]{0,60}$/D', $id) ||
                isset($nodes[$id]) ||
                !in_array(
                    $k,
                    ["trigger", "email", "delay", "condition", "webhook"],
                    true
                ) ||
                !is_array($d) ||
                !is_numeric($n["position"]["x"] ?? null) ||
                !is_numeric($n["position"]["y"] ?? null)
            ) {
                throw new Exception(
                    esc_html__(
                        "Invalid block.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $nodes[$id] = $k;
            if ($k === "trigger") {
                $starts[] = $id;
            }
            if (!$live) {
                continue;
            }
            if ($k === "trigger") {
                $lim = $d["user_limit"] ?? "";
                if (
                    $lim !== "" &&
                    $lim !== null &&
                    !preg_match(
                        '/^(0|[1-9][0-9]{0,4}|100000)$/D',
                        (string) $lim
                    )
                ) {
                    throw new Exception(
                        esc_html__(
                            "The run limit must be an integer between 0 and 100000.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $ev = $d["event"] ?? "";
                if (
                    !in_array(
                        $ev,
                        [
                            "register",
                            "order",
                            "status",
                            "cf7",
                            "incoming",
                            "campaign"
                        ],
                        true
                    )
                ) {
                    throw new Exception(
                        esc_html__(
                            "Choose a trigger.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                if (
                    ($ev === "cf7" && !$cat["cf7"]) ||
                    (in_array($ev, ["order", "status"]) && !$cat["woo"])
                ) {
                    throw new Exception(
                        esc_html__(
                            "The plugin required for this event is inactive.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $source =
                    [
                        "cf7" => "forms",
                        "order" => "statuses",
                        "status" => "statuses",
                        "register" => "roles"
                    ][$ev] ?? null;
                $v = (string) ($d["filter"] ?? "");
                if (
                    $source &&
                    $v !== "" &&
                    !in_array($v, array_column($cat[$source], "value"), true)
                ) {
                    throw new Exception(
                        esc_html__(
                            "The selected value is no longer available. Update the Start block.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
            }
            if (
                $k === "email" &&
                (trim($d["subject"] ?? "") === "" ||
                    trim($d["body"] ?? "") === "")
            ) {
                throw new Exception(
                    esc_html__(
                        "Enter a subject and email content.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if (
                $k === "webhook" &&
                (!wp_http_validate_url($d["url"] ?? "") ||
                    strpos($d["url"], "https://") !== 0)
            ) {
                throw new Exception(
                    esc_html__(
                        "Enter a public HTTPS URL.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if (
                $k === "delay" &&
                !(($d["mode"] ?? "") === "until"
                    ? self::dateval($d["at"] ?? "")
                    : $d["mode"] === "minutes" &&
                        ctype_digit((string) $d["minutes"]) &&
                        $d["minutes"] <= 525600)
            ) {
                throw new Exception(
                    esc_html__(
                        "Check the delay.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if (
                $k === "condition" &&
                ((!in_array(
                    $d["field"] ?? "",
                    [
                        "total",
                        "status",
                        "email",
                        "role",
                        "order_id",
                        "name",
                        "form_id",
                        "user_id"
                    ],
                    true
                ) &&
                    !preg_match(
                        '/^cf7_[a-z0-9_-]+$/',
                        (string) ($d["field"] ?? "")
                    )) ||
                    !in_array(
                        $d["op"] ?? "",
                        ["eq", "gt", "lt", "contains"],
                        true
                    ) ||
                    trim($d["value"] ?? "") === "")
            ) {
                throw new Exception(
                    esc_html__(
                        "Check the condition.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
        }
        foreach ($g["edges"] as $e) {
            $a = $e["source"];
            $b = $e["target"];
            $h = $e["sourceHandle"] ?? "next";
            if (
                !isset($nodes[$a], $nodes[$b]) ||
                $nodes[$b] === "trigger" ||
                isset($links[$a][$h]) ||
                !in_array(
                    $h,
                    $nodes[$a] === "condition" ? ["yes", "no"] : ["next"],
                    true
                )
            ) {
                throw new Exception(
                    esc_html__(
                        "Check the connections.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $links[$a][$h] = $b;
        }
        if (!$live) {
            return;
        }
        if (count($starts) !== 1 || count($nodes) < 2) {
            throw new Exception(
                esc_html__(
                    "Connect one Start block to the next step.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
        $seen = [];
        $visit = function ($id) use (&$seen, &$visit, $links, $nodes) {
            if (($seen[$id] ?? 0) === 1) {
                throw new Exception(
                    esc_html__(
                        "Loops are not allowed.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if (isset($seen[$id])) {
                return;
            }
            $seen[$id] = 1;
            foreach ($links[$id] ?? [] as $b) {
                $visit($b);
            }
            $seen[$id] = 2;
        };
        $visit($starts[0]);
        if (count($seen) !== count($nodes)) {
            throw new Exception(
                esc_html__(
                    "The canvas contains disconnected blocks.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
    }
    static function campaign_api($path, $r, $flow, $post)
    {
        global $wpdb;
        $ct = $wpdb->prefix . self::key("campaigns");
        $jt = $wpdb->prefix . self::key("jobs");
        if (!$post) {
            throw new Exception(
                esc_html__(
                    "Workflow not found.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
        if ($path === "campaign_create") {
            $key = sanitize_key($r["batch"]);
            if (!$key || strlen($key) > 64) {
                throw new Exception(
                    esc_html__(
                        "Invalid campaign key",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $interval = absint($r["interval"]);
            if ($interval < 60 || $interval > 86400) {
                throw new Exception(
                    esc_html__(
                        "Enter an interval between 1 and 1440 minutes.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if ($post->post_status !== "publish") {
                throw new Exception(
                    esc_html__(
                        "Save and enable the workflow.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $g = self::graph($flow);
            $start = "";
            foreach ($g["nodes"] as $n) {
                if (
                    $n["type"] === "trigger" &&
                    $n["data"]["event"] === "campaign"
                ) {
                    $start = $n["id"];
                }
            }
            if (!$start) {
                throw new Exception(
                    esc_html__(
                        "Select the Manual campaign trigger.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $old = $wpdb->get_row(
                $wpdb->prepare(
                    "SELECT id,flow_id FROM %i WHERE batch_key=%s",
                    $ct,
                    $key
                )
            );
            if ($old) {
                if ((int) $old->flow_id !== $flow) {
                    throw new Exception(
                        esc_html__(
                            "Duplicate key.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                return ["campaign_id" => (int) $old->id];
            }
            $ok = $wpdb->insert($ct, [
                "flow_id" => $flow,
                "batch_key" => $key,
                "graph" => wp_json_encode($g),
                "start_node" => $start,
                "state" => "draft",
                "interval_sec" => $interval,
                "next_at" => 0,
                "created" => time()
            ]);
            if (!$ok) {
                throw new Exception(
                    esc_html__(
                        "Could not create the campaign.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            return ["campaign_id" => (int) $wpdb->insert_id];
        }
        if ($path === "campaign_list") {
            $list = $wpdb->get_results(
                $wpdb->prepare(
                    "SELECT id,state,interval_sec,next_at,created FROM %i WHERE flow_id=%d ORDER BY id DESC LIMIT 20",
                    $ct,
                    $flow
                ),
                ARRAY_A
            );
            foreach ($list as &$c) {
                $c["counts"] = $wpdb->get_results(
                    $wpdb->prepare(
                        "SELECT state,COUNT(*) n FROM %i WHERE campaign_id=%d GROUP BY state",
                        $jt,
                        $c["id"]
                    ),
                    OBJECT_K
                );
            }
            return $list;
        }
        $cid = absint($r["campaign_id"]);
        $c = $wpdb->get_row(
            $wpdb->prepare(
                "SELECT * FROM %i WHERE id=%d AND flow_id=%d",
                $ct,
                $cid,
                $flow
            )
        );
        if (!$c) {
            throw new Exception(
                esc_html__(
                    "Campaign not found.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
        if ($path === "campaign_add") {
            if ($c->state !== "draft") {
                throw new Exception(
                    esc_html__(
                        "Addresses can only be added before launch.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $emails = $r["emails"];
            if (!is_array($emails) || count($emails) > 200) {
                throw new Exception(
                    esc_html__(
                        "Limit: 200 addresses per request.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $graph = json_decode($c->graph, true);
            $added = 0;
            foreach ($emails as $email) {
                $email = strtolower(trim($email));
                if (!is_email($email)) {
                    throw new Exception(
                        esc_html__(
                            "The list contains an invalid email address.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                if (
                    self::allow("campaign", ["email" => $email], $flow) &&
                    self::enqueue(
                        $flow,
                        $graph,
                        $c->start_node,
                        ["email" => $email],
                        "paced-" . $c->batch_key,
                        $cid
                    )
                ) {
                    $added++;
                }
            }
            return ["added" => $added];
        }
        $action = $r["action"];
        if ($action === "start" || $action === "resume") {
            if ($post->post_status !== "publish") {
                throw new Exception(
                    esc_html__(
                        "Workflow paused.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            if (!in_array($c->state, ["draft", "paused"], true)) {
                throw new Exception(
                    esc_html__(
                        "Campaign already started.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $count = $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT COUNT(*) FROM %i WHERE campaign_id=%d",
                    $jt,
                    $cid
                )
            );
            if (!$count) {
                throw new Exception(
                    esc_html__(
                        "Recipient list is empty.",
                        "dimabozz-visual-email-workflows"
                    )
                );
            }
            $wpdb->update($ct, ["state" => "running"], ["id" => $cid]);
        } elseif ($action === "pause") {
            $wpdb->update(
                $ct,
                ["state" => "paused"],
                ["id" => $cid, "state" => "running"]
            );
        } else {
            throw new Exception(
                esc_html__("Unknown action.", "dimabozz-visual-email-workflows")
            );
        }
        return ["ok" => true];
    }
    static function public_webhook($r)
    {
        global $wpdb;
        $id = absint($r["flow"]);
        $p = get_post($id);
        $token = (string) $r->get_header("x_msf_token");
        $hash = (string) get_post_meta(
            $id,
            "_" . self::key("webhook_hash"),
            true
        );
        if (
            !$p ||
            $p->post_type !== self::key("flow") ||
            !$hash ||
            !hash_equals($hash, hash("sha256", $token))
        ) {
            return new WP_Error(
                "dbzew_auth",
                __("Invalid key.", "dimabozz-visual-email-workflows"),
                ["status" => 403]
            );
        }
        if ($p->post_status !== "publish") {
            return new WP_Error(
                "dbzew_paused",
                __("Workflow disabled.", "dimabozz-visual-email-workflows"),
                ["status" => 409]
            );
        }
        $g = self::graph($id);
        $start = "";
        foreach ($g["nodes"] ?? [] as $n) {
            if (
                $n["type"] === "trigger" &&
                ($n["data"]["event"] ?? "") === "incoming"
            ) {
                $start = $n["id"];
            }
        }
        if (!$start) {
            return new WP_Error(
                "dbzew_trigger",
                __(
                    "Select the Incoming webhook trigger.",
                    "dimabozz-visual-email-workflows"
                ),
                ["status" => 409]
            );
        }
        $email = trim((string) $r->get_param("email"));
        $event = trim((string) $r->get_param("event_id"));
        $name = sanitize_text_field((string) $r->get_param("name"));
        if (!is_email($email) || $event === "" || strlen($event) > 200) {
            return new WP_Error(
                "dbzew_invalid",
                __(
                    "Provide a valid email and event_id (up to 200 characters).",
                    "dimabozz-visual-email-workflows"
                ),
                ["status" => 400]
            );
        }
        $ctx = ["email" => $email, "name" => $name];
        if (!self::allow("incoming", $ctx, $id)) {
            return new WP_Error(
                "dbzew_denied",
                __(
                    "Run blocked by a site filter.",
                    "dimabozz-visual-email-workflows"
                ),
                ["status" => 403]
            );
        }
        $hashkey = hash(
            "sha256",
            $id .
                "|external-" .
                hash("sha256", $event) .
                "|" .
                strtolower($email)
        );
        $table = $wpdb->prefix . self::key("jobs");
        if (
            $wpdb->get_var(
                $wpdb->prepare(
                    "SELECT id FROM %i WHERE event_key=%s",
                    $table,
                    $hashkey
                )
            )
        ) {
            return new WP_REST_Response(["status" => "duplicate"], 200);
        }
        if (
            !self::enqueue(
                $id,
                $g,
                $start,
                $ctx,
                "external-" . hash("sha256", $event)
            )
        ) {
            if (self::$enqueue_reason === "limit") {
                return new WP_REST_Response(["status" => "limit_reached"], 200);
            }
            return new WP_Error(
                "dbzew_queue",
                __(
                    "Could not add the job to the queue.",
                    "dimabozz-visual-email-workflows"
                ),
                ["status" => 500]
            );
        }
        return new WP_REST_Response(["status" => "queued"], 202);
    }
    static function routes()
    {
        foreach ([self::API, "mail-studio/v1"] as $webhook_namespace) {
            register_rest_route($webhook_namespace, "/webhook/(?P<flow>\d+)", [
                "methods" => "POST",
                "permission_callback" => "__return_true",
                "callback" => [__CLASS__, "public_webhook"]
            ]);
        }
        foreach (
            [
                "letter_templates" => "GET",
                "letter_template_save" => "POST",
                "test_mail" => "POST",
                "cf7_fields" => "GET",
                "webhook_key" => "POST",
                "campaign_create" => "POST",
                "campaign_add" => "POST",
                "campaign_action" => "POST",
                "campaign_list" => "GET",
                "recipients" => "GET",
                "diagnostics" => "GET",
                "run_due" => "POST",
                "catalog" => "GET",
                "flows" => "GET",
                "save" => "POST",
                "jobs" => "GET",
                "delete" => "POST",
                "incoming" => "POST",
                "campaign" => "POST"
            ]
            as $p => $m
        ) {
            register_rest_route(self::API, "/" . $p, [
                "methods" => $m,
                "permission_callback" => function () {
                    return current_user_can("manage_options");
                },
                "callback" => function ($r) use ($p) {
                    try {
                        return self::api($p, $r);
                    } catch (Throwable $e) {
                        return new WP_Error("dbzew_error", $e->getMessage(), [
                            "status" => 400
                        ]);
                    }
                }
            ]);
        }
    }
    static function api($path, $r)
    {
        global $wpdb;
        $id = absint($r["id"]);
        $p = $id ? get_post($id) : null;
        if ($id && (!$p || $p->post_type !== self::key("flow"))) {
            throw new Exception(
                esc_html__(
                    "Workflow not found.",
                    "dimabozz-visual-email-workflows"
                )
            );
        }
        $t = $wpdb->prefix . self::key("jobs");
        switch ($path) {
            case "letter_templates":
                $out = [];
                foreach (
                    get_posts([
                        "post_type" => self::key("letter_tpl"),
                        "post_status" => "private",
                        "numberposts" => -1,
                        "orderby" => "ID",
                        "order" => "DESC"
                    ])
                    as $item
                ) {
                    $v = get_post_meta(
                        $item->ID,
                        "_" . self::key("layout"),
                        true
                    );
                    if (is_array($v)) {
                        $out[] = array_merge($v, [
                            "key" => $item->ID,
                            "name" => $item->post_title
                        ]);
                    }
                }
                return $out;
            case "letter_template_save":
                $name = sanitize_text_field($r["name"]);
                $design = $r["design"];
                $subject = sanitize_text_field($r["subject"]);
                if (
                    !$name ||
                    !is_array($design) ||
                    empty($design["blocks"]) ||
                    strlen(wp_json_encode($design)) > 500000
                ) {
                    throw new Exception(
                        esc_html__(
                            "Enter a name and a nonempty layout of up to 500 KB.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $v = ["subject" => $subject, "design" => $design];
                $key = wp_insert_post(
                    wp_slash([
                        "post_type" => self::key("letter_tpl"),
                        "post_status" => "private",
                        "post_title" => $name
                    ]),
                    true
                );
                if (is_wp_error($key)) {
                    throw new Exception(
                        esc_html__(
                            "Could not create the email template.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                if (
                    !add_post_meta(
                        $key,
                        "_" . self::key("layout"),
                        wp_slash($v),
                        true
                    )
                ) {
                    wp_delete_post($key, true);
                    throw new Exception(
                        esc_html__(
                            "Could not save the layout.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                return array_merge($v, ["key" => $key, "name" => $name]);
            case "test_mail":
                $email = trim((string) $r["email"]);
                $subject = (string) $r["subject"];
                $html = (string) $r["body"];
                if (
                    !is_email($email) ||
                    strlen($subject) > 1500 ||
                    trim($subject) === "" ||
                    trim($html) === "" ||
                    strlen($html) > 500000
                ) {
                    throw new Exception(
                        esc_html__(
                            "Check the address, subject, and email size.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $sample = [
                    "name" => __("Anna", "dimabozz-visual-email-workflows"),
                    "email" => $email,
                    "order_id" => "12345",
                    "total" => "3 500",
                    "status" => "completed",
                    "role" => "customer",
                    "form_id" => "1",
                    "unsubscribe_url" => "https://example.org/"
                ];
                foreach ([$html, $subject] as $part) {
                    preg_match_all(
                        "/\{\{(cf7_[a-zA-Z0-9_-]+)\}\}/",
                        $part,
                        $matches
                    );
                    foreach ($matches[1] as $tag) {
                        $sample[$tag] = __(
                            "Example",
                            "dimabozz-visual-email-workflows"
                        );
                    }
                }
                if (
                    !wp_mail(
                        $email,
                        __("[Test] ", "dimabozz-visual-email-workflows") .
                            sanitize_text_field(
                                self::render($subject, $sample)
                            ),
                        self::render($html, $sample, true),
                        ["Content-Type: text/html; charset=UTF-8"]
                    )
                ) {
                    throw new Exception(
                        esc_html__(
                            "wp_mail did not accept the test email.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                return ["accepted" => true];
            case "cf7_fields":
                $form = absint($r["form_id"]);
                if (!$form || !class_exists("WPCF7_ContactForm")) {
                    throw new Exception(
                        esc_html__(
                            "Contact Form 7 is inactive.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                return self::cf7_fields($form);
            case "webhook_key":
                if (!$p) {
                    throw new Exception(
                        esc_html__(
                            "Save the workflow first.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $token = bin2hex(random_bytes(32));
                update_post_meta(
                    $id,
                    "_" . self::key("webhook_hash"),
                    hash("sha256", $token)
                );
                return [
                    "token" => $token,
                    "url" => rest_url(self::API . "/webhook/" . $id)
                ];
            case "campaign_create":
            case "campaign_add":
            case "campaign_action":
            case "campaign_list":
                return self::campaign_api($path, $r, $id, $p);
            case "recipients":
                $q = trim(sanitize_text_field($r["q"] ?? ""));
                if (strlen($q) < 2 || strlen($q) > 160) {
                    return [];
                }
                $query = new WP_User_Query([
                    "number" => 20,
                    "blog_id" => get_current_blog_id(),
                    "search" => "*" . $q . "*",
                    "search_columns" => [
                        "display_name",
                        "user_email",
                        "user_login"
                    ],
                    "fields" => ["display_name", "user_email"],
                    "orderby" => "display_name",
                    "order" => "ASC"
                ]);
                return array_values(
                    array_map(function ($u) {
                        return [
                            "name" => $u->display_name,
                            "email" => $u->user_email
                        ];
                    }, $query->get_results())
                );
            case "run_due":
                if (!$id || $p->post_status !== "publish") {
                    throw new Exception(
                        esc_html__(
                            "Choose an active workflow.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                self::work($id);
                return ["ok" => true];
            case "diagnostics":
                $now = time();
                return [
                    "server" => $now,
                    "next" => wp_next_scheduled(self::TICK),
                    "cron" => get_option(self::key("last_cron"), 0),
                    "manual" => get_option(self::key("last_manual"), 0),
                    "disabled" => defined("DISABLE_WP_CRON") && DISABLE_WP_CRON,
                    "scheduleError" => get_option(self::key("sched_error"), ""),
                    "ready" => (int) $wpdb->get_var(
                        $wpdb->prepare(
                            "SELECT COUNT(*) FROM %i WHERE state='waiting' AND due<=%d AND flow_id=%d",
                            $t,
                            $now,
                            $id
                        )
                    ),
                    "first" => $wpdb->get_var(
                        $wpdb->prepare(
                            "SELECT MIN(due) FROM %i WHERE state='waiting' AND flow_id=%d",
                            $t,
                            $id
                        )
                    ),
                    "rows" => $wpdb->get_results(
                        $wpdb->prepare(
                            "SELECT id,ts,flow_id,job_id,order_id,stage,detail FROM %i WHERE (%d=0 OR flow_id=%d OR flow_id=0) ORDER BY id DESC LIMIT 150",
                            $wpdb->prefix . self::key("trace"),
                            $id,
                            $id
                        )
                    )
                ];
            case "catalog":
                return self::catalog();
            case "flows":
                if ($id) {
                    return [
                        "id" => $id,
                        "title" => $p->post_title,
                        "active" => $p->post_status === "publish",
                        "graph" => self::graph($id)
                    ];
                }
                return array_map(function ($p) {
                    return [
                        "id" => $p->ID,
                        "title" => $p->post_title,
                        "active" => $p->post_status === "publish"
                    ];
                }, self::flows());
            case "save":
                $g = $r["graph"];
                $active = (bool) $r["active"];
                self::check($g, $active);
                $x = wp_insert_post(
                    wp_slash([
                        "ID" => $id,
                        "post_type" => self::key("flow"),
                        "post_status" => $active ? "publish" : "draft",
                        "post_title" =>
                            sanitize_text_field($r["title"]) ?:
                            __("Untitled", "dimabozz-visual-email-workflows"),
                        "meta_input" => [
                            "_" . self::key("graph") => wp_json_encode(
                                $g,
                                JSON_UNESCAPED_UNICODE
                            )
                        ]
                    ]),
                    true
                );
                if (is_wp_error($x)) {
                    throw new Exception(
                        esc_html__(
                            "Could not save workflow.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                return ["id" => $x];
            case "jobs":
                return $wpdb->get_results(
                    $wpdb->prepare(
                        "SELECT id,state,node,due,note,payload FROM %i WHERE flow_id=%d ORDER BY id DESC LIMIT 100",
                        $t,
                        $id
                    )
                );
            case "delete":
                if (!$p || $p->post_status === "publish") {
                    throw new Exception(
                        esc_html__(
                            "Pause the workflow first.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                if (!wp_delete_post($id, true)) {
                    throw new Exception(
                        esc_html__(
                            "Deletion failed.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $wpdb->delete($t, ["flow_id" => $id]);
                return ["ok" => true];
            case "incoming":
                $email = sanitize_email($r["email"]);
                $key = sanitize_text_field($r["event_id"]);
                if (!is_email($email) || !$key) {
                    throw new Exception(
                        esc_html__(
                            "Provide email and event_id.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                self::event(
                    "incoming",
                    [
                        "email" => $email,
                        "name" => sanitize_text_field($r["name"] ?? "")
                    ],
                    "api-" . $key
                );
                return ["ok" => true];
            case "campaign":
                if (!$p || $p->post_status !== "publish") {
                    throw new Exception(
                        esc_html__(
                            "Enable the workflow.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $g = self::graph($id);
                $start = "";
                foreach ($g["nodes"] as $n) {
                    if (
                        $n["type"] === "trigger" &&
                        $n["data"]["event"] === "campaign"
                    ) {
                        $start = $n["id"];
                    }
                }
                if (!$start) {
                    throw new Exception(
                        esc_html__(
                            "Select the Manual campaign trigger.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                $list = array_unique(
                    preg_split(
                        "/[\s,;]+/",
                        trim($r["emails"]),
                        -1,
                        PREG_SPLIT_NO_EMPTY
                    )
                );
                if (!$list || count($list) > 500 || empty($r["batch"])) {
                    throw new Exception(
                        esc_html__(
                            "Enter between 1 and 500 addresses.",
                            "dimabozz-visual-email-workflows"
                        )
                    );
                }
                foreach ($list as $e) {
                    if (!is_email($e)) {
                        throw new Exception(
                            esc_html__(
                                "The list contains an invalid email address.",
                                "dimabozz-visual-email-workflows"
                            )
                        );
                    }
                }
                $c = 0;
                foreach ($list as $e) {
                    if (
                        self::allow("campaign", ["email" => $e], $id) &&
                        self::enqueue(
                            $id,
                            $g,
                            $start,
                            ["email" => $e],
                            "batch-" . sanitize_text_field($r["batch"])
                        )
                    ) {
                        $c++;
                    }
                }
                return ["count" => $c];
        }
    }
}
add_action("init", function () {
    register_post_type(DBZEW_Studio::key("letter_tpl"), [
        "public" => false,
        "show_ui" => false,
        "supports" => ["title"]
    ]);
});
DBZEW_Studio::init();
register_activation_hook(__FILE__, ["DBZEW_Studio", "install"]);
register_deactivation_hook(__FILE__, function () {
    wp_clear_scheduled_hook(DBZEW_Studio::TICK);
});
