<?php
header('Content-Type: application/json');
/* A PHP warning printed into the response breaks the JSON - log it instead */
ini_set('display_errors', '0');
/* Gzip the response (~1 KB of JSON per lead: 6 months is ~10 MB raw, ~1 MB gzipped). ob_gzhandler
   only compresses when the browser sends Accept-Encoding: gzip */
if (extension_loaded('zlib') && !ini_get('zlib.output_compression')) ob_start('ob_gzhandler');
/* Invalid UTF-8 in one submission must not make json_encode fail for the whole range */
const REPORT_JSON_FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE;
$DB_JSON_ERRORS = true;

/* ── Read & validate JSON body ── */
$raw  = file_get_contents("php://input");
$data = json_decode($raw, true);

if (json_last_error() !== JSON_ERROR_NONE) {
    echo json_encode(['status' => 'error', 'error' => 'Invalid JSON input']);
    exit;
}

/* ── Select database (unknown keys fall back to default in conn.php) ── */
$ACTIVE_DB = $data['db'] ?? 'landing';
require __DIR__ . '/../conn.php';

$from  = $data['from']  ?? null;
$to    = $data['to']    ?? null;
/* 6 months of Healthray is ~10,000 leads, so the old 10,000 default cut off the oldest ones */
$limit = isset($data['limit']) ? (int)$data['limit'] : 50000;
if ($limit < 1 || $limit > 50000) $limit = 50000;

/* ── Validate date format (YYYY-MM-DD) ── */
function isValidDate($d)
{
    if (!$d) return false;
    $dt = DateTime::createFromFormat('Y-m-d', $d);
    return $dt && $dt->format('Y-m-d') === $d;
}

if (!isValidDate($from) || !isValidDate($to)) {
    echo json_encode(['status' => 'error', 'error' => 'Invalid or missing date parameters']);
    exit;
}

/* ── Dates are India time (IST) ──
   The From / To dates people pick are IST calendar days, but created_date is not always IST:
     - Healthray logged created_date in IST (and submit_time in UTC) until lead id 18360 (16 Jun 2026, 19:29 IST),
       then switched: from that id on, created_date is UTC and submit_time is IST.
     - Botphonic has always logged both in UTC.
   Filtering on raw created_date shifted every range by 5½ hours (e.g. "Today" missed leads from midnight to
   05:30 IST and "Yesterday" took them instead). So each row's IST time is worked out first and the range is
   applied to that. The table has no index on created_date, so this costs no extra scan.
   UTC_FROM_ID: rows with id >= this have created_date in UTC (0 = always UTC). */
$UTC_FROM_ID = ['landing' => 18360, 'botphonic' => 0];
$dbKey     = db_resolve_key();
$utcFromId = $UTC_FROM_ID[$dbKey] ?? 0;
$fromTs = $from . ' 00:00:00';
$toTs   = $to   . ' 23:59:59';

/* ── Safe query using prepared statement ── */
$stmt = $conn->prepare(
    "SELECT id, form_id, form_data, created_date, lead_ist
     FROM (
         SELECT id, form_id, form_data, created_date,
                DATE_ADD(created_date, INTERVAL IF(id >= ?, 330, 0) MINUTE) AS lead_ist
         FROM   wp_cf7anyapi_logs
         /* coarse pre-filter on the raw column (a day either side covers the 5½ h shift) */
         WHERE  created_date >= DATE_SUB(?, INTERVAL 1 DAY)
           AND  created_date <= DATE_ADD(?, INTERVAL 1 DAY)
     ) t
     WHERE  lead_ist >= ? AND lead_ist <= ?
     ORDER  BY id DESC
     LIMIT  ?"
);

if (!$stmt) {
    error_log('get_report prepare failed: ' . $conn->error);
    http_response_code(500);
    echo json_encode(['status' => 'error', 'error' => 'Could not query the leads table - see the PHP error log']);
    exit;
}

$stmt->bind_param("issssi", $utcFromId, $fromTs, $toTs, $fromTs, $toTs, $limit);
$stmt->execute();
$result = $stmt->get_result();

/* Some sites' Contact Form 7 setups (e.g. Botphonic) log UTM fields under a "_cf7"-suffixed key instead of the plain name Healthray uses. Alias the plain key onto the same value (when the plain key isn't already present) so the dashboard's breakdown widgets/filters - which read the plain key - work the same regardless of which site's data is loaded. The original "_cf7" key is left in place too, so it still shows up in the raw column list. */
$utmKeyAliases = [
    'utm_campaign' => 'utm_campaign_cf7',
    'utm_source'   => 'utm_source_cf7',
    'utm_medium'   => 'utm_medium_cf7',
];

/* ── Decode rows ── */
$rows      = [];
$allColSet = [];          // ordered array - preserves first-seen order
$allColMap = [];          // hash for O(1) duplicate check (replaces in_array loop)
$fetched   = 0;           // rows read from the table (the limit applies to these)
$skipped   = 0;           // rows whose form_data isn't valid JSON - reported so the page can warn

while ($r = $result->fetch_assoc()) {
    $fetched++;
    $decoded = json_decode($r['form_data'], true);
    if (!is_array($decoded)) { $skipped++; continue; }
    $decoded['created_date'] = $r['created_date'];
    $decoded['form_id'] = (int)$r['form_id'];   // internal: Healthray's Size / Type column reads it
    $decoded['lead_id'] = (int)$r['id'];        // internal: the log row id (real-lead overrides, new-lead detection)
    /* Healthray before the switch: submit_time was UTC, but the page reads Healthray's submit_time as IST -
       use the row's IST time so old leads show the right time and day. (Botphonic's submit_time is UTC and
       the page converts it, so it is left as logged.) */
    if ($dbKey === 'landing' && $r['lead_ist'] === $r['created_date']) {   // id < switch: created_date is IST
        $decoded['submit_time'] = $r['lead_ist'];
    }

    foreach ($utmKeyAliases as $plainKey => $altKey) {
        if (!isset($decoded[$plainKey]) && isset($decoded[$altKey])) {
            $decoded[$plainKey] = $decoded[$altKey];
        }
    }

    foreach (array_keys($decoded) as $col) {
        if (!isset($allColMap[$col])) {
            $allColMap[$col] = true;
            $allColSet[]     = $col;
        }
    }

    $rows[] = $decoded;
}

$stmt->close();

/* ── Guard: no rows ── */
if (empty($rows)) {
    echo json_encode([
        'status'     => 'success',
        'total'      => 0,
        'skipped'    => $skipped,
        'rows'       => [],
        'allColumns' => [],
        'defaultShow' => [],
    ], REPORT_JSON_FLAGS);
    exit;
}

/* ── Default visible columns ── */
$defaultShow = [
    'your-name',
    'your-email',
    'your-number',
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'your-city',
    'submit_time',
    'handl_url_cf7-264',
];

/* Only include defaultShow cols that actually exist in the data */
$defaultShow = array_values(array_intersect($allColSet, $defaultShow));

$json = json_encode([
    'status'      => 'success',
    'total'       => count($rows),
    'skipped'     => $skipped,
    'truncated'   => $fetched >= $limit,   // true → more rows exist beyond the limit
    'limit'       => $limit,
    'rows'        => $rows,
    'allColumns'  => $allColSet,
    'defaultShow' => $defaultShow,
], REPORT_JSON_FLAGS);
if ($json === false) {
    error_log('get_report json_encode: ' . json_last_error_msg());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'error' => 'Could not build the report - see the PHP error log']);
    exit;
}
echo $json;
