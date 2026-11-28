# Student Job Finder

Search live internships and first jobs for students in Rwanda and other
countries, filter and sort them, and apply on the employer's site.

- **Live site:** https://www.clovistek.tech
- **Demo video:** (link added after recording)
- **Repository:** https://github.com/cyubahiro-clovis/playing-around-with-apis

## Why this app

Students looking for an internship in Rwanda have to check many job sites
one by one. This app pulls live job posts from many sites into one page
through the JSearch API. Students can then narrow the results by job type,
city or keyword and go straight to the employer's application page.

## Features

- Search by job title or field, in Rwanda or 8 other countries.
- Filter the results by keyword, job type, city and "Remote only".
- Sort by best match, job title, company or newest.
- Load more results (the next page of the same search).
- Job cards with the company logo, badges (job type, city, remote, posted
  date and salary when listed), a short preview, the full description and
  an Apply button that opens the original job post.
- Clear messages while searching, when nothing is found, when the filters
  hide every job, and when something goes wrong.
- Works on phones as well as laptops.

## How it works

```
Browser --HTTPS--> lb-01: HAProxy (round robin)
                     |--> web-01: Nginx :80 --> gunicorn 127.0.0.1:5000 --> Flask app --> JSearch API
                     |--> web-02: Nginx :80 --> gunicorn 127.0.0.1:5000 --> Flask app --> JSearch API
```

- The page only talks to my Flask backend (`/api/jobs`). The backend adds
  the API key and calls JSearch, so the key never reaches the browser.
- Each search is cached on the server for 6 hours, and filtering and sorting
  happen in the browser on jobs that are already loaded. Only a new search
  or "Load more" uses an API request.

## Project structure

```
app.py                 Flask backend: the page and /api/jobs (key, cache, errors)
templates/index.html   The page
static/style.css       The design (navy, works on phones)
static/script.js       Search, filters, sorting, Load more, job cards
gunicorn.conf.py       How gunicorn runs the app on the servers
deploy/                Server config: systemd service, Nginx site, HAProxy
requirements.txt       Python packages
.gitignore             Keeps .env (the API key) and venv out of Git
```

## Run it locally

You need Python 3.8 or newer and a free RapidAPI key.

1. Get a key: create a RapidAPI account, open the
   [JSearch page](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch),
   subscribe to the free Basic plan and copy your `X-RapidAPI-Key`.
2. Download the project and install the packages:
   ```
   git clone https://github.com/cyubahiro-clovis/playing-around-with-apis.git
   cd playing-around-with-apis
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```
3. Create a file named `.env` in the project folder with one line:
   `RAPIDAPI_KEY=` followed by your key. Git ignores this file, so the key
   is never uploaded.
4. Start the app with `python3 app.py` and open http://127.0.0.1:5000

## Deployment on web-01 and web-02

Both web servers run Ubuntu 20.04. On each server:

```
sudo apt-get update
sudo apt-get install -y python3-venv git
git clone https://github.com/cyubahiro-clovis/playing-around-with-apis jobfinder
cd jobfinder
python3 -m venv venv
venv/bin/pip install --upgrade pip
venv/bin/pip install -r requirements.txt
```

The key is copied from my laptop, so it is never typed on a server or stored
in Git:

```
scp -i ~/.ssh/school .env ubuntu@3.9.169.54:jobfinder/       # web-01
scp -i ~/.ssh/school .env ubuntu@18.175.240.149:jobfinder/   # web-02
chmod 600 .env    # on each server: only the ubuntu user can read it
```

The app runs as a systemd service, so it starts when the server boots and
restarts if it crashes ([deploy/jobfinder.service](deploy/jobfinder.service)):

```
sudo cp deploy/jobfinder.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now jobfinder
```

Nginx receives visitors on port 80, passes them to gunicorn on
127.0.0.1:5000 and adds an `X-Served-By` header with the server's name
([deploy/nginx.conf](deploy/nginx.conf)):

```
sudo cp deploy/nginx.conf /etc/nginx/sites-available/jobfinder
cd /etc/nginx/sites-enabled
sudo ln -s ../sites-available/jobfinder .
sudo rm default
sudo nginx -t
sudo systemctl reload nginx
```

Check on each server: `curl -sI localhost` answers `200 OK` with
`X-Served-By: 7261-web-01` (or `7261-web-02`).

To update a server after a new push:
`cd ~/jobfinder && git pull && sudo systemctl restart jobfinder`

## Load balancer (lb-01)

HAProxy on lb-01 receives every visit to www.clovistek.tech and sends each
one to the next web server in turn (round robin). It also handles HTTPS with
a Let's Encrypt certificate and redirects plain HTTP to HTTPS. The full file
is [deploy/haproxy.cfg](deploy/haproxy.cfg); this is the part that does the
work:

```
frontend http_front
    bind *:80
    redirect scheme https code 301 if ! { ssl_fc }
    mode http
    default_backend web_servers

frontend https_front
    bind *:443 ssl crt /etc/haproxy/certs/clovistek.tech.pem
    mode http
    http-request set-header X-Forwarded-Proto https
    default_backend web_servers

backend web_servers
    balance roundrobin
    server 7261-web-01 3.9.169.54:80 check
    server 7261-web-02 18.175.240.149:80 check
```

`check` makes HAProxy test each web server regularly and stop sending
visitors to one that stops answering.

Test: four requests in a row are answered by the two servers in turn.

```
$ for i in 1 2 3 4; do curl -sI https://www.clovistek.tech | grep -i served; done
x-served-by: 7261-web-01
x-served-by: 7261-web-02
x-served-by: 7261-web-01
x-served-by: 7261-web-02

$ curl -sI http://www.clovistek.tech
HTTP/1.1 301 Moved Permanently
location: https://www.clovistek.tech/
```

## API

- **JSearch** by OpenWeb Ninja collects job posts from Google for Jobs and
  job sites in real time.
- Documentation: https://www.openwebninja.com/api/jsearch/docs
- RapidAPI page, where the key comes from:
  https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch
- Endpoint used: `GET https://jsearch.p.rapidapi.com/search-v2` with
  `query`, `country`, `num_pages=1`, and `cursor` for the next page. The key
  goes in the `x-rapidapi-key` header.
- The free Basic plan allows 200 requests a month.

## Error handling

| Situation | What the user sees | Status code |
|---|---|---|
| Empty search | Please type a job to search. | 400 |
| Key missing on the server | Server is missing its API key. | 500 |
| JSearch takes over 20 seconds | The job service is too slow. | 504 |
| JSearch can't be reached | Cannot reach the job service. | 502 |
| JSearch returns an error | The job service had a problem. | 502 |
| Monthly limit reached | Search limit reached. Try later. | 429 |
| No results | No jobs found. Try a broader word, like internship, or another country. | 200 |
| Filters hide every job | No jobs match these filters. Clear the keyword or choose All. | 200 |
| Our server can't be reached | Could not reach the server. Try again. | none |

## Security

- The API key lives only in `.env` on each server (`chmod 600`), loaded with
  python-dotenv. `.gitignore` keeps it out of GitHub, and the browser never
  sees it.
- Job posts come from other websites, so the page escapes their text before
  showing it. This stops a job post from running scripts on the page (XSS).
  Apply buttons only accept `http` and `https` links.
- The whole site uses HTTPS. gunicorn only listens on 127.0.0.1, so visitors
  can only reach the app through Nginx.

## Challenges

1. **200 requests a month.** Every search costs a request, and my own testing
   could have used them all. I cache each search on the server for 6 hours
   and do filtering and sorting in the browser, so only new searches and
   "Load more" call the API. The trade-off: each web server has its own
   cache, so the same search can cost one request on each server.
2. **Incomplete job data in Rwanda.** In my first Kigali search, only 1 of
   10 jobs had a posted date, none had a salary, and most internships were
   labelled "Full-time". Sorting by salary or date would have looked broken,
   so the filters and sorts use fields that are filled in: job type, city,
   keyword, title and company.
3. **Older Python on the servers.** The servers run Python 3.8, which the
   newest Flask doesn't support. `requirements.txt` isn't pinned, so pip
   installs the newest versions each machine supports (Flask 3.0.3 on the
   servers).
4. **Files in the wrong folder.** My CSS and JavaScript first ended up in
   `templates/`, and the page loaded with no design and no jobs. Flask's log
   showed `404` for `/static/style.css`, which taught me that Flask serves
   these files only from `static/`.
5. **Typos that fail silently.** Mistakes in HTML, CSS and JavaScript don't
   show an error in the terminal. I found mine with the browser console
   (F12), and config typos with `nginx -t` and `systemctl status`.

## Credits

- Job data: [JSearch API](https://www.openwebninja.com/api/jsearch) by
  OpenWeb Ninja, through RapidAPI.
- Python packages: Flask, Requests, python-dotenv and gunicorn.
- Servers: Nginx, HAProxy and a Let's Encrypt certificate.
- Font: Bricolage Grotesque by Mathieu Triay, from Google Fonts (SIL Open
  Font License).
- Company logos and job posts belong to their employers and job sites.

## Author

Clovis Cyubahiro MWISENEZA, Web Infrastructure Summative 
(GitHub: [cyubahiro-clovis](https://github.com/cyubahiro-clovis))