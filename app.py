import time
import logging
from flask import Flask, jsonify, render_template, request
import feedparser
from bs4 import BeautifulSoup
import requests

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_EXPIRY = 600  # Cache feed for 10 minutes
feed_cache = {
    "data": None,
    "last_updated": 0
}

# High-fidelity mock updates to serve as fallback if the live feed is offline or empty
FALLBACK_UPDATES = [
    {
        "id": "fallback_1",
        "date": "June 15, 2026",
        "category": "Feature",
        "content": "<p>Use Gemini Cloud Assist to analyze your SQL queries and receive recommendations to <a href=\"https://docs.cloud.google.com/bigquery/docs/use-cloud-assist#optimize-query\" target=\"_blank\">optimize query performance in BigQuery</a>. This feature is available to customers who use BigQuery editions. This feature is in Preview.</p>",
        "link": "https://docs.cloud.google.com/bigquery/docs/release-notes#June_15_2026",
        "raw_text": "[Feature] Use Gemini Cloud Assist to analyze your SQL queries and receive recommendations to optimize query performance in BigQuery. This feature is available to customers who use BigQuery editions. This feature is in Preview."
    },
    {
        "id": "fallback_2",
        "date": "June 15, 2026",
        "category": "Issue",
        "content": "<p>Support for configuring daily token quotas for BigQuery generative AI functions has been temporarily disabled. We are working to restore this feature as soon as possible.</p>",
        "link": "https://docs.cloud.google.com/bigquery/docs/release-notes#June_15_2026",
        "raw_text": "[Issue] Support for configuring daily token quotas for BigQuery generative AI functions has been temporarily disabled. We are working to restore this feature as soon as possible."
    },
    {
        "id": "fallback_3",
        "date": "June 08, 2026",
        "category": "Feature",
        "content": "<p>BigQuery now supports search indexes for columns of type <code>JSON</code>. You can create a search index on one or more JSON columns to speed up query filters that use the <code>SEARCH</code> function. This feature is GA.</p>",
        "link": "https://docs.cloud.google.com/bigquery/docs/release-notes#June_08_2026",
        "raw_text": "[Feature] BigQuery now supports search indexes for columns of type JSON. You can create a search index on one or more JSON columns to speed up query filters that use the SEARCH function. This feature is GA."
    },
    {
        "id": "fallback_4",
        "date": "May 25, 2026",
        "category": "Deprecation",
        "content": "<p>Support for the legacy SQL syntax in scheduled query executions will be deprecated starting September 2026. We recommend migrating your scheduled queries to standard SQL syntax. For details, see <a href=\"https://docs.cloud.google.com/bigquery/docs/reference/standard-sql/migrating-from-legacy-sql\" target=\"_blank\">Migrating from legacy SQL</a>.</p>",
        "link": "https://docs.cloud.google.com/bigquery/docs/release-notes#May_25_2026",
        "raw_text": "[Deprecation] Support for the legacy SQL syntax in scheduled query executions will be deprecated starting September 2026. We recommend migrating your scheduled queries to standard SQL syntax. For details, see Migrating from legacy SQL."
    },
    {
        "id": "fallback_5",
        "date": "May 12, 2026",
        "category": "Changed",
        "content": "<p>The limit on the number of partitions per partitioned table has been increased from 4,000 to 10,000. This increase allows for finer-grained daily partitioning over longer historical ranges. For more information, see <a href=\"https://docs.cloud.google.com/bigquery/docs/partitioned-tables\" target=\"_blank\">Partitioned tables</a>.</p>",
        "link": "https://docs.cloud.google.com/bigquery/docs/release-notes#May_12_2026",
        "raw_text": "[Changed] The limit on the number of partitions per partitioned table has been increased from 4,000 to 10,000. This increase allows for finer-grained daily partitioning over longer historical ranges. For more information, see Partitioned tables."
    }
]

def fetch_and_parse_feed():
    logging.info(f"Fetching feed from {FEED_URL}")
    try:
        response = requests.get(FEED_URL, timeout=12)
        response.raise_for_status()
        feed = feedparser.parse(response.content)
    except Exception as e:
        logging.error(f"Error fetching feed: {str(e)}")
        if feed_cache["data"]:
            logging.info("Returning expired cache as fallback")
            return feed_cache["data"], True
        raise e

    parsed_updates = []
    
    for entry in feed.entries:
        date = entry.get('title')
        link = entry.get('link')
        
        content_value = ""
        if 'content' in entry and entry.content:
            content_value = entry.content[0].value
        elif 'summary' in entry:
            content_value = entry.summary
        else:
            content_value = entry.get('description', '')

        if not content_value:
            continue
            
        soup = BeautifulSoup(content_value, 'html.parser')
        headers = soup.find_all('h3')
        
        if not headers:
            raw_text = soup.get_text().strip()
            parsed_updates.append({
                "id": entry.get('id', link),
                "date": date,
                "category": "Update",
                "content": content_value,
                "link": link,
                "raw_text": raw_text
            })
            continue
            
        for i, h3 in enumerate(headers):
            category = h3.get_text().strip()
            
            sibling = h3.next_sibling
            content_parts = []
            while sibling and sibling.name != 'h3':
                if sibling.name:
                    content_parts.append(str(sibling))
                sibling = sibling.next_sibling
                
            content_html = "".join(content_parts).strip()
            temp_soup = BeautifulSoup(content_html, 'html.parser')
            raw_text = temp_soup.get_text().strip()
            raw_text = " ".join(raw_text.split())
            update_id = f"{entry.get('id', link)}__part_{i}"
            
            parsed_updates.append({
                "id": update_id,
                "date": date,
                "category": category,
                "content": content_html,
                "link": link,
                "raw_text": raw_text
            })
            
    if not parsed_updates:
        logging.warning("Parsed feed was empty. Serving static fallback notes.")
        return FALLBACK_UPDATES, True
        
    return parsed_updates, False

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    warning_message = None
    
    if force_refresh or not feed_cache["data"] or (now - feed_cache["last_updated"] > CACHE_EXPIRY):
        try:
            updates, is_fallback = fetch_and_parse_feed()
            feed_cache["data"] = updates
            feed_cache["last_updated"] = now
            if is_fallback:
                warning_message = "Serving offline fallback release notes."
            else:
                logging.info(f"Parsed {len(updates)} updates. Cache refreshed.")
        except Exception as e:
            logging.error(f"Failed to refresh feed: {str(e)}")
            if feed_cache["data"]:
                return jsonify({
                    "success": True,
                    "warning": "Could not connect to Google feed. Showing cached data.",
                    "updates": feed_cache["data"],
                    "last_updated": feed_cache["last_updated"]
                }), 200
            else:
                logging.info("Cache is empty. Serving static fallback release notes.")
                return jsonify({
                    "success": True,
                    "warning": "Could not connect to Google feed. Showing offline fallback notes.",
                    "updates": FALLBACK_UPDATES,
                    "last_updated": now
                }), 200

    return jsonify({
        "success": True,
        "warning": warning_message,
        "updates": feed_cache["data"],
        "last_updated": feed_cache["last_updated"]
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
