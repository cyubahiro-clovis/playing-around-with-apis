import os 
import time 

import requests 
from dotenv import load_dotenv 
from flask import Flask, jsonify, render_template, request 

load_dotenv() 
API_KEY = os.getenv("RAPIDAPI_KEY") 
API_HOST = "jsearch.p.rapidapi.com"
API_URL = "https://" + API_HOST + "/search-v2" 
CACHE_SECONDS = 6 * 60 * 60 

app = Flask(__name__) 
cache = {} 
@app.route("/") 
def home(): 
    return render_template("index.html") 
@app.route("/api/jobs") 
def search_jobs(): 
    query = request.args.get("query", "").strip() 
    country = request.args.get("country", "rw") 
    cursor =request.args.get("cursor", "") 
    if query == "" or len(query) > 100: 
        return jsonify(error="Please type a job to search."), 400 
    if not API_KEY: 
        return jsonify(error="Server is missing its API key."), 500 
    cache_key = query.lower() + "|" + country + "|" + cursor 
    if cache_key in cache: 
        saved_time, saved_result = cache[cache_key] 
        if time.time() - saved_time < CACHE_SECONDS: 
            return jsonify(saved_result) 

    params = {"query": query, "country": country, "num_pages": 1} 
    if cursor: 
        params["cursor"] = cursor 
    headers = {"x-rapidapi-key": API_KEY,
               "x-rapidapi-host": API_HOST} 
    try: 
        response = requests.get(API_URL, params=params,
                               headers=headers, timeout=20) 
    except requests.exceptions.Timeout: 
        return jsonify(error="The job service is too slow."), 504
    except requests. exceptions.RequestException: 
        return jsonify(error="Cannot reach the job service."), 502 

    if response.status_code == 429: 
        return jsonify(error="Search limit reached. Try later."), 429  
    if response.status_code != 200: 
        app.logger.error("Jsearch said %s", response.status_code)  
        return jsonify(error="The job service had a problem."), 502 
    data =response.json().get("data", {}) 
    result = {"jobs": data.get("jobs", []),
              "cursor": data.get("cursor")} 
    cache[cache_key] = (time.time(), result) 
    return jsonify(result) 

if __name__ == "__main__": 
    app.run(debug=True) 
