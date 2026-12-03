# ExamTithi Candidate Sources & Feasibility Registry

> **Verification & Ethics Rules (Step 3):**
> - Only watch **official public notice pages** opened and confirmed by the project owner. **Never** include result-lookup pages requiring roll numbers or personal data, and never include third-party blogs.
> - Check `robots.txt` and site terms/copyright notices for every candidate URL and record them below.
> - Identify the bot clearly (`ExamTithiBot/0.1`), use per-domain delays and conditional requests (`ETag` / `Last-Modified`), and store only short extracted facts + official source links (never mirror whole pages or PDFs).
> - **Last local probe date:** `2026-12-03` using `ExamTithiBot/0.1`. GitHub runner reachability stays `Pending GH probe` until you run [Probe Candidate Sources (Manual)](../.github/workflows/probe-sources.yml) on GitHub Actions.

---

## 1. Exam Categories Covered

1. School Boards (`board`)
2. Union Public Service Commission (`upsc`)
3. Staff Selection Commission (`ssc`)
4. Banking Recruitment (`banking`)
5. Railways (`railways`)
6. NTA & National Entrance / Counselling (`nta`)
7. Punjab State Commissions & Recruitment (`state_psc`)
8. Local & State Universities (`university`)
9. Scholarships (`scholarship`)

---

## 2. Candidate Sources Registry (15 Grounded Sources; 5 Recommended for Round 1)

| # | Source Name | Category | Official URL | Verified by Owner? | Page Type | `robots.txt` Result (2026-12-03) | Terms Notes | Update Frequency Guess | Difficulty | Local Probe (`curl` / `urllib`) | GitHub Runner Reachable? | Fallback Decision | Selected for Round 1 (Top 5)? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **PSSSB Circulars** | `state_psc` | https://sssb.punjab.gov.in/circulars/ | `[ ]` | `html_list` *(also RSS `/feed/`)* | `200 Allow` (`Disallow: /wp-admin/`, `/wp-includes/`, `/xmlrpc.php`) | `/copyrights/` permits reuse with prominent source acknowledgement; `/disclaimer/` present | Multiple times weekly | `easy` | `200 OK` (`html`, 10 PDF links; RSS has `ETag`/`Last-Modified`) | `Pending GH probe` | `gh_actions` | **YES** |
| 2 | **PEC Chandigarh E-Notices** | `university` | https://pec.ac.in/notices | `[ ]` | `html_list` *(also RSS `/rss.xml`)* | `200 Allow` (Drupal standard paths allowed) | Public institutional notices; no restrictive crawl ban in `robots.txt` | Weekly | `easy` | `200 OK` (`html`, 20 PDF links; `/rss.xml` has 21 items) | `Pending GH probe` | `gh_actions` | **YES** |
| 3 | **Panjab University Datesheets** | `university` | https://exams.puchd.ac.in/datesheet.php | `[ ]` | `html_list` | `200 Allow` (`Disallow: /xmlrpc.php`, `/includes`) | `/show-disclaimer.php` advises verifying directly with PU | Weekly in exam seasons | `easy` | `200 OK` (`html`, 31 PDF links) | `Pending GH probe` | `gh_actions` | **YES** |
| 4 | **JoSAA Notices** | `nta` | https://josaa.nic.in/notices/ | `[ ]` | `html_list` | `200 Allow` (`Disallow: /wp-admin/` only) | `/terms-and-conditions/` advises verifying with JoSAA | Seasonal (daily May–Aug) | `easy` | `200 OK` (`html`, 73 list/row tags) | `Pending GH probe` | `gh_actions` | **YES** |
| 5 | **National Scholarship Portal Announcements** | `scholarship` | https://scholarships.gov.in/student-announcements | `[ ]` | `html_list` | `404` (no disallow file) | `/copyright-policy` forbids full reproduction; requires source acknowledgement (matches summary+link rule) | Monthly / seasonal | `easy` | `200 OK` via `curl` (`urllib` Windows SSL lacked CCA intermediate) | `Pending GH probe` | `gh_actions` *(ensure CA bundle in Step 4)* | **YES** |
| 6 | **BFUHS Faridkot Recruitment** | `university` | https://bfuhs.ggsmch.org/university-recruitment/ | `[ ]` | `html_list` | `200 Allow` (`Disallow: /wp-admin/` only) | Public recruitment circulars; `/wp-sitemap.xml` listed | Weekly / monthly | `easy` | `200 OK` (`ETag`, 24 PDF links) | `Pending GH probe` | `gh_actions` (Step 6) | No |
| 7 | **PPSC Announcements** | `state_psc` | https://ppsc.gov.in/index.aspx?page=309&tabid=34&tablinkid=1353&tablinkyes=1 | `[ ]` | `html_list` | `404` (no disallow file) | Public commission notices; ASP.NET WebForms | Multiple times weekly | `medium` | `200 OK` via `curl` (`urllib` Windows SSL lacked CCA intermediate) | `Pending GH probe` | `gh_actions` (Step 6) | No |
| 8 | **AIIMS Exams Notices** | `nta` | https://www.aiimsexams.ac.in/landingpage/notice | `[ ]` | `html_list` *(Next.js SSR)* | `404` (no disallow file) | `/landingpage/info/terms-condition` & privacy policy linked | Weekly / seasonal | `medium` | `200 OK` (`ETag`, 35 KB SSR HTML) | `Pending GH probe` | `gh_actions` (Step 6) | No |
| 9 | **NTA Main Portal** | `nta` | https://nta.ac.in/ | `[ ]` | `html_list` | `404` (no disallow file) | Official central agency portal; serves as alternate notice hub for `jeemain`/`neet` | Multiple times weekly | `medium` | `200 OK` via `curl` (`Last-Modified`; `urllib` SSL chain error) | `Pending GH probe` | `official_rss_or_alt_page` (Step 6) | No |
| 10 | **PSEB All News & Updates** | `board` | https://www.pseb.ac.in/allnewsandupdates | `[ ]` | `html_list` | `200 Allow: /` for `*` (`Content-Signal: search=yes,ai-train=no,use=reference`; AI training crawlers disallowed) | `/terms-conditions` & `/disclaimer` linked; **must use no-LLM rules only (`ai-train=no`)** | Weekly / exam season | `medium` | `200 OK` via `curl` (`ConnectionResetError` in `urllib`) | `Pending GH probe` | `gh_actions` w/ no-LLM rule or `skip` | No |
| 11 | **IBPS Portal** | `banking` | https://www.ibps.in/ | `[ ]` | `html_list` *(declares `/index.php/feed/`)* | `404` (no disallow file) | Public banking exam notices | Weekly / monthly | `medium` | `200 OK` on initial `curl`, TLS reset on fast repeat / `urllib` | `Pending GH probe` | Test on GH runner; else `self_hosted` / `skip` | No |
| 12 | **SSC Portal** | `ssc` | https://ssc.gov.in/ | `[ ]` | `html_list` *(client-rendered SPA)* | `404` (no disallow file) | Public GoI recruitment notices | Multiple times weekly | `hard` | `200 OK` via `curl` (`ETag`/`Last-Modified`, SPA shell) | `Pending GH probe` | Inspect official public API or `skip` | No |
| 13 | **CBSE Main Portal** | `board` | https://www.cbse.gov.in/ | `[ ]` | `html_list` | `403` (bot-blocked) | Unreadable to `ExamTithiBot/0.1` locally (`HTTP 403`) | Weekly | `hard` | `HTTP 403` (`curl` & `urllib`) | `Pending GH probe` | `official_rss_or_alt_page` or `skip` | No |
| 14 | **UPSC Main Portal** | `upsc` | https://www.upsc.gov.in/ | `[ ]` | `html_list` | `403` (bot-blocked) | Unreadable to `ExamTithiBot/0.1` locally (`HTTP 403`) | Weekly | `hard` | `HTTP 403` (`curl` & `urllib`) | `Pending GH probe` | `official_rss_or_alt_page`, `self_hosted`, or `skip` | No |
| 15 | **RRB Chandigarh** | `railways` | https://www.rrbcdg.gov.in/ | `[ ]` | `html_list` | TLS error (`SEC_E_UNTRUSTED_ROOT` / handshake fail) | Unreachable cleanly in Windows TLS (`rrbajmer` & `rrbsecunderabad` timed out at 12s) | Weekly | `hard` | TLS error (`curl` & `urllib`) | `Pending GH probe` | Test on Ubuntu GH runner; else `self_hosted` / `skip` | No |

---

## 3. Round 1 Selection Rationale & Technical Findings

1. **Selected Round 1 Top 5 (`PSSSB Circulars`, `PEC Chandigarh E-Notices`, `Panjab University Datesheets`, `JoSAA Notices`, `National Scholarship Portal`):**
   - All 5 returned `200 OK` with server-rendered HTML lists/tables (`8` to `31` linked notices/PDFs directly in HTML), allow polite crawling in `robots.txt` (`200 Allow` or no restrictions), and span Punjab state recruitment, Punjab/Chandigarh university exams, national counselling, and national scholarships.
   - Note that `PSSSB` (`/feed/`) and `PEC` (`/rss.xml`) also expose official RSS feeds if preferred in Step 4/6.
2. **Important Technical Observation for Step 4:**
   - Several `.gov.in` portals (`scholarships.gov.in`, `ppsc.gov.in`, `nta.ac.in`, `ssc.gov.in`) failed Windows Python `urllib`'s default SSL verification (`CERTIFICATE_VERIFY_FAILED: unable to get local issuer certificate`) while succeeding cleanly via Windows Schannel `curl.exe`. Step 4's fetcher must **never** disable TLS verification (`verify=False`) — test whether `ubuntu-latest` / `certifi` or OS trust (`truststore`) validates these chains cleanly.
   - For **PSEB** (`www.pseb.ac.in`), `robots.txt` explicitly declares `Content-Signal: search=yes,ai-train=no,use=reference`; therefore ExamTithi must never send PSEB text to AI model training and should extract PSEB notices via deterministic rules only (Step 5) if added in Step 6.

---

## 4. Fallback Policy for Unreachable or Blocked Sources

If `.github/workflows/probe-sources.yml` confirms a source times out, returns `403`, or fails TLS on GitHub runners:

1. **`official_rss_or_alt_page`:** Use another official endpoint from the same authority (e.g., `nta.ac.in` for NTA exam notices).
2. **`self_hosted`:** Only if `robots.txt` and terms allow it, run that single source's job on a GitHub self-hosted runner on your computer.
3. **`skip`:** Drop the source cleanly and document why in Section 2 rather than spoofing User-Agents or bypassing blocks.
