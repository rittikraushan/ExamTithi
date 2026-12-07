# ExamTithi Candidate Sources & Feasibility Registry

> **Verification & Ethics Rules (Step 3):**
> - Only watch **official public notice pages** opened and confirmed by the project owner. **Never** include result-lookup pages requiring roll numbers or personal data, and never include third-party blogs.
> - Check `robots.txt` and site terms/copyright notices for every candidate URL and record them below.
> - Identify the bot clearly (`ExamTithiBot/0.1`), use per-domain delays and conditional requests (`ETag` / `Last-Modified`), and store only short extracted facts + official source links (never mirror whole pages or PDFs).
> - **Local probe date:** `2026-12-03` (`ExamTithiBot/0.1`).
> - **GitHub Actions probe:** Completed `2026-12-03` via [Probe Candidate Sources (Manual)](https://github.com/rittikraushan/ExamTithi/actions/runs/47153727856#summary-144421939431).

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

## 2. Candidate Sources Registry (15 Grounded Sources; 5 GH-Reachable Selected for Round 1)

| # | Source Name | Category | Official URL | Verified by Owner? | Page Type | `robots.txt` Result | Terms Notes | Update Frequency Guess | Difficulty | Local Probe (`curl` / `urllib`) | GitHub Runner Reachable? | Fallback Decision | Selected for Round 1 (Top 5)? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **PEC Chandigarh E-Notices** (`pec_notices`) | `university` | https://pec.ac.in/notices | `[x]` | `html_list` *(also RSS `/rss.xml`)* | `200 Allow` (`GH: 206`) | Public institutional notices; no restrictive crawl ban | Weekly | `easy` | `200 OK` (`html`, 20 PDF links) | `Yes (GH: 200)` | `gh_actions` | **Live (Step 4–5, min 5)** |
| 2 | **Panjab University Datesheets** (`pu_datesheets`) | `university` | https://exams.puchd.ac.in/datesheet.php | `[x]` | `html_list` | `200 Allow` (`GH: 206`; `/xmlrpc.php`, `/includes` only) | `/show-disclaimer.php` advises verifying directly with PU | Weekly in exam seasons | `easy` | `200 OK` (`html`, 31 PDF links) | `Yes (GH: 200)` | `gh_actions` | **Live (Step 6 B1, min 10)** |
| 3 | **JoSAA Notices** (`josaa_notices`) | `nta` | https://josaa.nic.in/notices/ | `[x]` | `html_list` | `200 Allow` (`GH: 206`; `/wp-admin/` only) | `/terms-and-conditions/` advises verifying with JoSAA | Seasonal (daily May–Aug) | `easy` | `200 OK` (`html`, 73 list/row tags) | `Yes (GH: 200)` | `gh_actions` | **Live (Step 6 B1, min 1)** |
| 4 | **BFUHS Faridkot Recruitment** (`bfuhs_recruitment`) | `university` | https://bfuhs.ggsmch.org/university-recruitment/ | `[x]` | `html_list` | `200 Allow` (`GH: 200`; `/wp-admin/` only) | Public recruitment circulars; `/wp-sitemap.xml` listed | Weekly / monthly | `easy` | `200 OK` (`ETag`, 24 PDF links) | `Yes (GH: 200, ETag)` | `gh_actions` | **Live (Step 6 B1, min 10)** |
| 5 | **AIIMS Exams Notices** | `nta` | https://www.aiimsexams.ac.in/landingpage/notice | `[x]` | `html_list` *(Next.js CSR shell)* | `404` (`GH: 404`) | `/landingpage/info/terms-condition` & privacy policy linked | Weekly / seasonal | `hard` | `200 OK` (CSR shell only, no SSR notices) | `Yes (GH: 200, ETag)` | Defer (`CSR` — needs API/skip) | Deferred |
| 6 | **IBPS Portal** (`ibps_portal`) | `banking` | https://www.ibps.in/ | `[x]` | `html_list` *(declares `/index.php/feed/`)* | `404` (`GH: 404`) | Public banking exam notices | Weekly / monthly | `medium` | `200 OK` (`4` `.custom-card` notices) | `Yes (GH: 200)` | `gh_actions` | **Live (Step 6 B2, min 2)** |
| 7 | **NTA Main Portal** (`nta_portal`) | `nta` | https://nta.ac.in/ | `[x]` | `html_list` | `404` (`GH: 404`) | Official central agency portal; fallback hub for `jeemain`/`neet` | Multiple times weekly | `medium` | `200 OK` (`Last-Modified`, `marquee` notices) | `Yes (GH: 200, Last-Mod)` | `gh_actions` | **Live (Step 6 B2, min 10)** |
| 8 | **PSEB All News & Updates** (`pseb_news`) | `board` | https://www.pseb.ac.in/allnewsandupdates | `[x]` | `html_list` | `200 Allow: /` (`GH: 200`, `Content-Signal: search=yes,ai-train=no,use=reference`) | `/terms-conditions` & `/disclaimer` linked; **no-LLM rules only (`ai-train=no`)** | Weekly / exam season | `medium` | `200 OK` (`71` table rows) | `Yes (GH: 200)` | `gh_actions` (no-LLM) | **Live (Step 6 B2, min 10)** |
| 9 | **SSC Portal** | `ssc` | https://ssc.gov.in/ | `[ ]` | `html_list` *(client-rendered SPA)* | `404` (`GH: 404`) | Public GoI recruitment notices | Multiple times weekly | `hard` | `200 OK` via `curl` (SPA shell) | `Yes (GH: 200, ETag, Last-Mod)` | Inspect public JSON API or `skip` | No |
| 10 | **National Scholarship Portal Announcements** (`nsp_announcements`) | `scholarship` | https://scholarships.gov.in/student-announcements | `[x]` | `html_list` | `404` (`GH: 404`) | `/copyright-policy` forbids full reproduction; requires source acknowledgement | Monthly / seasonal | `easy` | `200 OK` via `GET` (`14` announcements) | `No on HEAD (GH: HTTP 404)` | `gh_actions` (`GET`) | **Live (Step 6 B3, min 5)** |
| 11 | **PSSSB Circulars** | `state_psc` | https://sssb.punjab.gov.in/circulars/ | `[ ]` | `html_list` *(also RSS `/feed/`)* | `200 Allow` (`GH: ERR: URLError`) | `/copyrights/` permits reuse with source acknowledgement | Multiple times weekly | `easy` | `200 OK` (`html`, 10 PDF links) | `No (GH: ERR: URLError)` | `self_hosted` or `skip` | No |
| 12 | **PPSC Announcements** | `state_psc` | https://ppsc.gov.in/index.aspx?page=309&tabid=34&tablinkid=1353&tablinkyes=1 | `[ ]` | `html_list` | `404` (`GH: ERR: URLError`) | Public commission notices; ASP.NET WebForms | Multiple times weekly | `medium` | `200 OK` via `curl` (`urllib` SSL error) | `No (GH: ERR: URLError)` | `self_hosted` or `skip` | No |
| 13 | **CBSE Main Portal** | `board` | https://www.cbse.gov.in/ | `[ ]` | `html_list` | `403` (`GH: HTTP 403`) | Bot-blocked (`HTTP 403`) on both local and GH runners | Weekly | `hard` | `HTTP 403` | `No (GH: HTTP 403)` | `official_rss_or_alt_page` or `skip` | No |
| 14 | **UPSC Main Portal** | `upsc` | https://www.upsc.gov.in/ | `[ ]` | `html_list` | `403` (`GH: HTTP 403`) | Bot-blocked (`HTTP 403`) on both local and GH runners | Weekly | `hard` | `HTTP 403` | `No (GH: HTTP 403)` | `official_rss_or_alt_page`, `self_hosted`, or `skip` | No |
| 15 | **RRB Chandigarh** | `railways` | https://www.rrbcdg.gov.in/ | `[ ]` | `html_list` | TLS / reachability error (`GH: ERR: URLError`) | Unreachable from both local and GH runners | Weekly | `hard` | TLS error | `No (GH: ERR: URLError)` | `self_hosted` or `skip` | No |
| 16 | **CUET (UG) NTA Portal** (`cuet_nta`) | `nta` | https://cuet.nta.nic.in/ | `[x]` | `html_list` | `404` | Official NTA CUET UG portal; PDFs on `cdnbbsr.s3waas.gov.in` | Weekly / seasonal | `easy` | `200 OK` (`11` `.gen-list` notices) | `Untested (local 200 OK)` | `gh_actions` | **Live (Step 6 B3, min 5)** |
| 17 | **Panjab University Exam Notice Board** (`pu_noticeboard`) | `university` | https://exams.puchd.ac.in/show-noticeboard.php?nbid=1 | `[x]` | `html_list` | `200 Allow` | `/show-disclaimer.php` advises verifying directly with PU | Multiple times weekly | `easy` | `200 OK` (`1,491` noticeboard links) | `200 OK (same host as PU Datesheets)` | `gh_actions` | **Live (Step 6 B3, min 10)** |
| 18 | **BPSC Notices & Announcements** (`bpsc_notices`) | `state_psc` | https://bpsc.bihar.gov.in/ | `[x]` | `html_list` | `200 Allow: /` | Official Bihar PSC notices & results | Multiple times weekly | `easy` | `200 OK` (`12` PDF notices) | `Verified live GET` | `gh_actions` | **Live (Batch 4, min 5)** |
| 19 | **HPSC Advertisements & Announcements** (`hpsc_notices`) | `state_psc` | https://hpsc.gov.in/en-us/Instructions | `[x]` | `html_list` | `200 Allow` | Official Haryana PSC recruitments & notices | Multiple times weekly | `easy` | `200 OK` (`50` capped PDF notices) | `Timed out from GH Actions US runner` | `self_hosted` | **Self-hosted / manual India IP only (min 10)** |
| 20 | **RPSC News & Press Notes** (`rpsc_news`) | `state_psc` | https://rpsc.rajasthan.gov.in/news | `[x]` | `html_list` | `404` | Official Rajasthan PSC news & exam press notes | Multiple times weekly | `easy` | `200 OK` (`25` capped PDF notices) | `Network unreachable from GH Actions US runner` | `self_hosted` | **Self-hosted / manual India IP only (min 10)** |

---

## 3. Round 1 Selection Rationale (Updated From GitHub Actions Probe)

1. **Why Round 1 changed after the GitHub probe (`runs/47153727856`):**
   - `PSSSB Circulars` returned `ERR: URLError` from GitHub's `ubuntu-latest` runner, and `National Scholarship Portal` returned `HTTP 404` on `HEAD` (because NSP requires `GET` rather than `HEAD`).
   - Meanwhile, **9 candidate sources returned `200 OK` directly from GitHub runners**. We promoted **BFUHS Faridkot Recruitment** (`200`, `ETag: yes`, `robots.txt: 200`) and **AIIMS Exams Notices** (`200`, `ETag: yes`) into Round 1 alongside **PEC Chandigarh E-Notices**, **Panjab University Datesheets**, and **JoSAA Notices** — so **all 5 Round 1 sources are empirically verified `200 OK` on GitHub Actions**.
2. **Additional verified `200 OK` GH sources queued for Step 6:** `IBPS Portal`, `NTA Main Portal`, `PSEB All News & Updates` *(no-LLM rules only per `ai-train=no`)*, `SSC Portal` *(SPA investigation)*, and `National Scholarship Portal` *(using `GET`)*.
3. **Important Technical Observation for Step 4:**
   - Every Round 1 source works over standard TLS on GitHub's `ubuntu-latest` runner. Step 4's polite fetcher should use `GET` (not `HEAD`-only), keep TLS verification enabled (`certifi` / system CA), honor `ETag` and `Last-Modified`, enforce per-domain delays, and never spoof User-Agents.

---

## 4. Fallback Policy for Unreachable or Blocked Sources

If `.github/workflows/probe-sources.yml` shows a source times out, returns `403`, or fails TLS on GitHub runners:

1. **`official_rss_or_alt_page`:** Use another official endpoint from the same authority (e.g., `nta.ac.in` for NTA exam notices).
2. **`self_hosted`:** Only if `robots.txt` and terms allow it, run that single source's job on a GitHub self-hosted runner on your computer.
3. **`skip`:** Drop the source cleanly and document why in Section 2 rather than spoofing User-Agents or bypassing blocks.
