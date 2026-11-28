// The page talks only to the Flask backend, not to JSearch, 
// Meaning the API key stays on the server. 
 
const form = document.getElementById("search-form"); 
const queryInput = document.getElementById("query"); 
const countrySelect = document.getElementById("country"); 
const searchButton = document.getElementById("search-button"); 
const keywordInput = document.getElementById("keyword"); 
const typeSelect = document.getElementById("type"); 
const citySelect = document.getElementById("city"); 
const sortSelect = document.getElementById("sort"); 
const remoteBox = document.getElementById("remote"); 
const statusText = document.getElementById("status"); 
const results = document.getElementById("results"); 
const moreButton = document.getElementById("more"); 

let alljobs = []; 
let nextCursor = null; 

// A new search starts from an empty list.
form.addEventListener("submit", function (event) {
    event.preventDefault(); 
    alljobs = []; 
    nextCursor = null; 
    results.innerHTML = ""; 
    moreButton.hidden = true; 
    loadJobs();
}); 

moreButton.addEventListener("click", loadJobs); 

keywordInput.addEventListener("input", showJobs); 
typeSelect.addEventListener("change", showJobs); 
citySelect.addEventListener("change", showJobs);
remoteBox.addEventListener("change", showJobs); 
sortSelect.addEventListener("change", showJobs); 

async function loadJobs() {
    const params = new URLSearchParams(); 
    params.set("query", queryInput.value.trim()); 
    params.set("country", countrySelect.value); 
    if (nextCursor) {
        params.set("cursor", nextCursor); 
    }

    setBusy(true); 
    try {
        const response = await fetch("/api/jobs?" + params); 
        const data = await response.json(); 
        if (!response.ok) {
            showMessage(data.error || "Something went wrong. Try again.", true); 
            return; 
        } 
        alljobs = alljobs.concat(data.jobs); 
        nextCursor = data.cursor; 
        fillChoices(); 
        showJobs(); 
    } catch (error) {
        console.error(error); 
        showMessage("Could not reach the server. Try again.", true); 
    } finally {
        setBusy(false); 
    }
}

function setBusy(isBusy) {
    searchButton.disabled = isBusy; 
    moreButton.disabled = isBusy; 
    if (isBusy) {
        showMessage("Searching...this may take a few seconds.", false); 
    }
} 

function showMessage(text, isError) {
    statusText.textContent = text; 
    statusText.className = isError ? "error" : "";
} 

function showJobs() {
    const word =keywordInput.value.trim(). toLowerCase(); 
    let jobs = alljobs.filter(function (job) {
        const text = [job.job_title, job.employer_name, job.job_description] 
        .join(" ").toLowerCase(); 
        if (word && !text.includes(word)) return false; 
        if (typeSelect.value && job.job_employment_type !== typeSelect.value) {
            return false; 
        } 
        if (citySelect.value && cityOf(job) !== citySelect.value) return false; 
        if (remoteBox.checked && !job.job_is_remote) return false; 
        return true;
    }); 
    jobs = sortJobs(jobs); 

    results.innerHTML = jobs.map(makeCard).join(""); 
    moreButton.hidden = !nextCursor; 

    if (alljobs.length === 0) {
        showMessage("No jobs found. Try a broader word, like internship, " +
            "or another country.", false); 
    } else if (jobs.length === 0) {
        showMessage("No jobs match these filters. Clear the keyword " + 
            "or choose All.", false); 
    } else {
        showMessage("Showing " + jobs.length + " of " + alljobs.length + 
            " jobs.", false); 
    } 
}

function sortJobs(jobs) {
    const sorted = jobs.slice(); 
    if (sortSelect.value === "title") {
        sorted.sort(function (a, b) {
            return (a.job_title || "").localeCompare(b.job_title || ""); 
        }); 
    } else if (sortSelect.value === "company") {
        sorted.sort(function (a, b) {
            return (a.employer_name || "").localeCompare(b.employer_name || ""); 
        });
    } else if (sortSelect.value === "newest") {
        sorted.sort(function (a, b) {
            return (b.job_posted_at_timestamp || 0) - 
            (a.job_posted_at_timestamp || 0);
        }); 
    }
    return sorted; 
}

function fillChoices() {
    const types = alljobs.map(function (job) {
        return job.job_employment_type; 
    }); 
    fillSelect(typeSelect, "All job types", types); 
    fillSelect(citySelect, "All cities", alljobs.map(cityOf));
}

function fillSelect(select, firstLabel, values) {
    const chosen = select.value; 
    const unique = []; 
    values.forEach(function (value) {
        if (value && !unique.includes(value)) {
            unique.push(value); 
        }
    }); 
    unique.sort(); 
    select.innerHTML = "";
    select.add(new Option(firstLabel, "")); 
    unique.forEach(function (value) {
        select.add(new Option(value, value)); 
    }); 
    select.value = unique.includes(chosen) ? chosen : "";
} 

function cityOf(job) {
    return job.job_city || job.job_location || ""; 
} 

function makeCard(job) {
    const text = (job.job_description || "").replace(/\s+/g, " ");
    const preview = text.length > 220 ? text.slice(0, 220) + "..." : text;
    const link = safeLink(job.job_apply_link); 
    const site = job.job_publisher ? "Apply on " + job.job_publisher : "Apply";

    let logo = '<span class="logo">' +
    safe((job.employer_name || "?"). charAt(0)) + "</span>";
    if (job.employer_logo) {
        logo = '<img class="logo" alt="" loading="lazy" src="' + 
        safe(job.employer_logo) + 
        '" onerror="this.style.visibility=\'hidden\'">'; 
    }

    return `
    <article class="job"> 
    ${logo} 
    <div> 
    <h2>${safe(job.job_title)}</h2> 
    <p class="company">${safe(job.employer_name)}</p> 
    <p class="badges"> 
    ${badge(job.job_employment_type, "type")} 
    ${badge(cityOf(job), "place")} 
    ${badge(job.job_is_remote ? "Remote" : "", "remote")} 
    ${badge(job.job_posted_at ? "Posted " + job.job_posted_at : "", "date")} 
    ${badge(job.job_salary_string, "pay")} 
    </p>
    <p class="preview">${safe(preview)}</p> 
    <details> 
    <summary>Read the full description</summary> 
    <p class="full">${safe(job.job_description)}</p> 
    </details> 
    ${link ? `<a class="apply" href="${link}" target="_blank"
    rel="noopener">${safe(site)}</a>` : ""} 
    </div> 
    </article>`; 
} 

function badge(text, kind) {
    if (!text) return ""; 
    return '<span class="badge ' + kind + '">' + safe(text) + "</span>"; 
} 

// Job posts coming from other websites, we escape them before 
// putting them on our page (this blocks HTML/script injection). 
function safe(value) {
    return String(value || "") 
    .replaceAll("&", "&amp;") 
    .replaceAll("<", "&lt;") 
    .replaceAll(">", "&gt;") 
    .replaceAll('"', "&quot;"); 
} 

//Only allow real web links on the Apply button. 
function safeLink(url) {
    return url && url.startsWith("http") ? safe(url) : ""; 
} 

loadJobs(); 