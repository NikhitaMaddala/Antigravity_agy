document.addEventListener('DOMContentLoaded', () => {
    // --- STATE MANAGEMENT ---
    let appState = {
        updates: [],
        filteredUpdates: [],
        categories: new Set(),
        bookmarks: new Set(), // Set of bookmarked update IDs
        notes: {},            // Dictionary of update ID -> note text string
        selectedUpdateId: null,
        selectedStyle: 'direct',
        searchQuery: '',
        activeCategory: 'all', // 'all', 'starred', or specific category
        isLoading: false
    };

    // --- DOM ELEMENTS ---
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const statusInfo = document.getElementById('status-info');
    const statusText = statusInfo.querySelector('.status-text');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const categoryFilters = document.getElementById('category-filters');
    const feedStatsText = document.getElementById('feed-stats-text');
    const feedLoader = document.getElementById('feed-loader');
    const errorNotice = document.getElementById('error-notice');
    const errorTitle = document.getElementById('error-title');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const updatesFeed = document.getElementById('updates-feed');
    const exportControls = document.getElementById('export-controls');
    
    // Export Buttons
    const exportJsonBtn = document.getElementById('export-json-btn');
    const exportCsvBtn = document.getElementById('export-csv-btn');

    // Composer Elements
    const composerCard = document.getElementById('composer-card');
    const composerEmpty = document.getElementById('composer-empty');
    const composerActive = document.getElementById('composer-active');
    const selectedBadge = document.getElementById('selected-badge');
    const selectedDate = document.getElementById('selected-date');
    const selectedSummaryText = document.getElementById('selected-summary-text');
    const deselectBtn = document.getElementById('deselect-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCount = document.getElementById('char-count');
    const charProgress = document.getElementById('char-progress');
    const tweetBtn = document.getElementById('tweet-btn');
    const templateButtons = document.querySelectorAll('.btn-template');
    
    // Notes Elements
    const personalNotesTextarea = document.getElementById('personal-notes');
    const appendNoteBtn = document.getElementById('append-note-btn');

    // --- UTILITY FUNCTIONS ---
    function escapeHtml(text) {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // --- INITIALIZATION ---
    function initBookmarks() {
        const stored = localStorage.getItem('bq_bookmarks');
        if (stored) {
            try {
                appState.bookmarks = new Set(JSON.parse(stored));
            } catch (e) {
                console.error("Error loading bookmarks:", e);
                appState.bookmarks = new Set();
            }
        }
        updateAnalytics();
    }

    function saveBookmarks() {
        localStorage.setItem('bq_bookmarks', JSON.stringify(Array.from(appState.bookmarks)));
        updateAnalytics();
    }

    function initNotes() {
        const stored = localStorage.getItem('bq_notes');
        if (stored) {
            try {
                appState.notes = JSON.parse(stored);
            } catch (e) {
                console.error("Error loading notes:", e);
                appState.notes = {};
            }
        } else {
            appState.notes = {};
        }
    }

    function saveNotes() {
        localStorage.setItem('bq_notes', JSON.stringify(appState.notes));
    }

    // --- API CALLS ---
    async function fetchUpdates(forceRefresh = false) {
        if (appState.isLoading) return;
        
        setLoadingState(true);
        
        const url = `/api/updates${forceRefresh ? '?refresh=true' : ''}`;
        try {
            const response = await fetch(url);
            const data = await response.json();
            
            if (data.success || data.updates) {
                appState.updates = data.updates;
                
                if (data.warning) {
                    showStatusMessage(data.warning, 'warning');
                } else {
                    const timeString = new Date(data.last_updated * 1000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                    showStatusMessage(`Refreshed at ${timeString}`, 'success');
                }
                
                extractCategories();
                renderCategoryFilters();
                initBookmarks(); 
                initNotes();     // Load annotations
                applyFiltersAndRender();
                
                if (appState.selectedUpdateId) {
                    const stillExists = appState.updates.some(u => u.id === appState.selectedUpdateId);
                    if (!stillExists) {
                        deselectUpdate();
                    }
                }
                
                errorNotice.style.display = 'none';
            } else {
                showError(data.error || 'Failed to fetch release notes.');
            }
        } catch (err) {
            console.error('Fetch error:', err);
            showError('Network error. Check connection to Flask server.');
        } finally {
            setLoadingState(false);
        }
    }

    // --- UI STATE MUTATORS ---
    function setLoadingState(loading) {
        appState.isLoading = loading;
        if (loading) {
            refreshBtn.disabled = true;
            refreshIcon.classList.add('spin');
            statusInfo.classList.add('loading');
            statusText.textContent = 'Updating...';
            
            feedLoader.style.display = 'flex';
            updatesFeed.style.display = 'none';
            errorNotice.style.display = 'none';
            exportControls.style.display = 'none';
        } else {
            refreshBtn.disabled = false;
            refreshIcon.classList.remove('spin');
            statusInfo.classList.remove('loading');
            
            feedLoader.style.display = 'none';
        }
    }

    function showStatusMessage(text, type) {
        statusText.textContent = text;
        const dot = statusInfo.querySelector('.status-dot');
        
        if (type === 'success') {
            dot.style.backgroundColor = 'var(--color-success)';
        } else if (type === 'warning') {
            dot.style.backgroundColor = 'var(--color-deprecation)';
        } else {
            dot.style.backgroundColor = 'var(--color-issue)';
        }
    }

    function showError(message) {
        errorMessage.textContent = message;
        errorNotice.style.display = 'flex';
        updatesFeed.style.display = 'none';
        feedLoader.style.display = 'none';
        exportControls.style.display = 'none';
        showStatusMessage('Update failed', 'error');
    }

    // --- ANALYTICS PANEL LOGIC ---
    function updateAnalytics() {
        const total = appState.updates.length;
        const features = appState.updates.filter(u => u.category === 'Feature').length;
        const issues = appState.updates.filter(u => u.category === 'Issue').length;
        const starredCount = appState.bookmarks.size;

        document.getElementById('val-total').textContent = total;
        document.getElementById('val-features').textContent = features;
        document.getElementById('val-issues').textContent = issues;
        document.getElementById('val-starred').textContent = starredCount;
        
        document.getElementById('starred-badge-count').textContent = starredCount;
    }

    // --- TIMELINE DATE UTILS ---
    function getMonthYearKey(dateStr) {
        const parts = dateStr.split(' ');
        if (parts.length >= 3) {
            const month = parts[0];
            const year = parts[2];
            return `${month} ${year}`;
        }
        return 'Recent Updates';
    }

    function extractCategories() {
        appState.categories.clear();
        appState.updates.forEach(update => {
            if (update.category) {
                appState.categories.add(update.category);
            }
        });
    }

    function renderCategoryFilters() {
        const filterBadges = Array.from(categoryFilters.querySelectorAll('.badge-filter'));
        filterBadges.forEach(badge => {
            if (badge.dataset.category !== 'all' && badge.dataset.category !== 'starred') {
                badge.remove();
            }
        });

        const sortedCategories = Array.from(appState.categories).sort();
        sortedCategories.forEach(cat => {
            const btn = document.createElement('button');
            btn.className = `badge badge-filter`;
            btn.dataset.category = cat;
            btn.textContent = cat;
            
            if (appState.activeCategory === cat) {
                btn.classList.add('active');
            }
            
            btn.addEventListener('click', () => handleCategoryFilterClick(cat, btn));
            categoryFilters.appendChild(btn);
        });
    }

    function handleCategoryFilterClick(category, element) {
        categoryFilters.querySelectorAll('.badge-filter').forEach(btn => {
            btn.classList.remove('active');
        });
        element.classList.add('active');
        
        appState.activeCategory = category;
        applyFiltersAndRender();
    }

    function applyFiltersAndRender() {
        const query = appState.searchQuery.toLowerCase().trim();
        const activeCat = appState.activeCategory;

        appState.filteredUpdates = appState.updates.filter(update => {
            let categoryMatch = false;
            if (activeCat === 'all') {
                categoryMatch = true;
            } else if (activeCat === 'starred') {
                categoryMatch = appState.bookmarks.has(update.id);
            } else {
                categoryMatch = update.category === activeCat;
            }
            
            const searchMatch = !query || 
                update.date.toLowerCase().includes(query) ||
                update.category.toLowerCase().includes(query) ||
                update.raw_text.toLowerCase().includes(query) ||
                (appState.notes[update.id] && appState.notes[update.id].toLowerCase().includes(query)); // Include notes in search!
                
            return categoryMatch && searchMatch;
        });

        renderFeed();
    }

    // --- TIMELINE RENDERING ENGINE ---
    function renderFeed() {
        updatesFeed.innerHTML = '';
        
        if (appState.filteredUpdates.length === 0) {
            updatesFeed.innerHTML = `
                <div class="composer-empty-state" style="border: 1px solid var(--border-color); flex-grow:0; width:100%; padding: 48px 24px; left: -20px; position:relative;">
                    <h3>No updates found</h3>
                    <p>Try clearing your filters or search keywords.</p>
                </div>
            `;
            feedStatsText.textContent = 'Showing 0 updates';
            exportControls.style.display = 'none';
            updatesFeed.style.display = 'block';
            return;
        }

        feedStatsText.textContent = `Showing ${appState.filteredUpdates.length} of ${appState.updates.length} updates`;
        exportControls.style.display = 'flex';

        const groups = {};
        const monthOrdering = [];
        
        appState.filteredUpdates.forEach(update => {
            const key = getMonthYearKey(update.date);
            if (!groups[key]) {
                groups[key] = [];
                monthOrdering.push(key);
            }
            groups[key].push(update);
        });

        monthOrdering.forEach(monthKey => {
            const groupContainer = document.createElement('div');
            groupContainer.className = 'timeline-group';

            groupContainer.innerHTML = `
                <div class="timeline-month-header">
                    <div class="timeline-month-dot"></div>
                    <span class="timeline-month-title">${monthKey}</span>
                </div>
            `;

            const cardsWrapper = document.createElement('div');
            cardsWrapper.className = 'updates-feed';

            groups[monthKey].forEach(update => {
                const card = document.createElement('article');
                card.className = `update-card ${appState.selectedUpdateId === update.id ? 'selected' : ''}`;
                card.dataset.id = update.id;
                card.dataset.category = update.category;

                const isStarred = appState.bookmarks.has(update.id);
                const noteText = appState.notes[update.id] || '';
                
                const noteSnippetHtml = noteText ? `
                    <div class="card-note-badge">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5">
                            <path d="M12 20h9"></path>
                            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                        </svg>
                        <span class="card-note-text">${escapeHtml(noteText)}</span>
                    </div>
                ` : '';

                card.innerHTML = `
                    <div class="card-meta">
                        <div class="card-meta-left">
                            <span class="badge badge-cat">${update.category}</span>
                            <span class="card-date">${update.date}</span>
                        </div>
                        <div class="card-actions-wrapper">
                            <button class="card-bookmark-btn ${isStarred ? 'starred' : ''}" title="${isStarred ? 'Unstar update' : 'Star update'}">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="${isStarred ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.5">
                                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                                </svg>
                            </button>
                            <div class="card-select-indicator" title="Select to Tweet">
                                <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="card-content">
                        ${update.content}
                    </div>
                    ${noteSnippetHtml}
                    <div class="card-footer">
                        <a href="${update.link}" target="_blank" class="card-link" title="Open Google Release Notes website anchor">
                            <span>Original Note</span>
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                        </a>
                    </div>
                `;

                const bookmarkBtn = card.querySelector('.card-bookmark-btn');
                bookmarkBtn.addEventListener('click', (e) => {
                    e.stopPropagation(); 
                    toggleBookmark(update.id);
                });

                card.addEventListener('click', (e) => {
                    if (e.target.tagName === 'A' || e.target.closest('a') || e.target.tagName === 'BUTTON' || e.target.closest('button')) {
                        return;
                    }
                    
                    if (appState.selectedUpdateId === update.id) {
                        deselectUpdate();
                    } else {
                        selectUpdate(update.id);
                    }
                });

                cardsWrapper.appendChild(card);
            });

            groupContainer.appendChild(cardsWrapper);
            updatesFeed.appendChild(groupContainer);
        });

        updatesFeed.style.display = 'block';
    }

    // --- BOOKMARK MUTATORS ---
    function toggleBookmark(id) {
        if (appState.bookmarks.has(id)) {
            appState.bookmarks.delete(id);
        } else {
            appState.bookmarks.add(id);
        }
        saveBookmarks();

        if (appState.activeCategory === 'starred') {
            applyFiltersAndRender();
        } else {
            document.querySelectorAll(`.update-card[data-id="${id}"]`).forEach(card => {
                const btn = card.querySelector('.card-bookmark-btn');
                const isStarred = appState.bookmarks.has(id);
                
                if (isStarred) {
                    btn.classList.add('starred');
                    btn.querySelector('svg').setAttribute('fill', 'currentColor');
                } else {
                    btn.classList.remove('starred');
                    btn.querySelector('svg').setAttribute('fill', 'none');
                }
            });
        }
    }

    // --- SELECTION & COMPOSER LOGIC ---
    function selectUpdate(id) {
        appState.selectedUpdateId = id;
        
        document.querySelectorAll('.update-card').forEach(card => {
            if (card.dataset.id === id) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });

        const update = appState.updates.find(u => u.id === id);
        if (!update) return;

        composerCard.classList.add('has-selected');
        composerEmpty.style.display = 'none';
        
        selectedBadge.textContent = update.category;
        selectedDate.textContent = update.date;
        
        let cleanText = update.raw_text;
        const tag = `[${update.category}] `;
        if (cleanText.startsWith(tag)) {
            cleanText = cleanText.substring(tag.length);
        }
        selectedSummaryText.textContent = cleanText;
        
        // Populate personal notes textarea
        const currentNote = appState.notes[id] || '';
        personalNotesTextarea.value = currentNote;
        appendNoteBtn.style.display = currentNote.trim() ? 'block' : 'none';
        
        composerActive.style.display = 'flex';
        updateTweetDraft();
        tweetTextarea.focus();
    }

    function deselectUpdate() {
        appState.selectedUpdateId = null;
        
        document.querySelectorAll('.update-card').forEach(card => {
            card.classList.remove('selected');
        });

        composerCard.classList.remove('has-selected');
        composerActive.style.display = 'none';
        composerEmpty.style.display = 'flex';
    }

    function generateTweetDraft(update, style) {
        const date = update.date;
        const cat = update.category;
        const link = update.link;
        
        let prefix = "";
        let suffix = "";
        
        if (style === 'direct') {
            prefix = `BigQuery Update: [${cat}] (${date})\n`;
            suffix = `\n\nRead more: ${link}`;
        } else if (style === 'tech') {
            prefix = `⚙️ New BigQuery ${cat} (${date})\n`;
            suffix = `\n\nDetails: ${link} #BigQuery #GoogleCloud #Data`;
        } else if (style === 'hype') {
            prefix = `🚀 Cool new BigQuery ${cat} released! (${date})\n\n`;
            suffix = `\n\nCheck it out: ${link}`;
        }
        
        const maxBodyLen = 280 - prefix.length - suffix.length;
        
        let body = update.raw_text;
        const categoryTag = `[${cat}] `;
        if (body.startsWith(categoryTag)) {
            body = body.substring(categoryTag.length);
        }
        
        if (body.length > maxBodyLen && maxBodyLen > 5) {
            body = body.substring(0, maxBodyLen - 3) + "...";
        }
        
        return `${prefix}${body}${suffix}`;
    }

    function updateTweetDraft() {
        if (!appState.selectedUpdateId) return;
        const update = appState.updates.find(u => u.id === appState.selectedUpdateId);
        if (!update) return;

        const draft = generateTweetDraft(update, appState.selectedStyle);
        tweetTextarea.value = draft;
        handleTextareaInput();
    }

    function handleTextareaInput() {
        const text = tweetTextarea.value;
        const len = text.length;
        charCount.textContent = len;
        
        const radius = 8;
        const circumference = 2 * Math.PI * radius;
        charProgress.style.strokeDasharray = `${circumference} ${circumference}`;
        
        const counterContainer = document.querySelector('.character-counter');
        
        if (len > 280) {
            charProgress.style.strokeDashoffset = 0;
            charProgress.style.stroke = 'var(--color-issue)';
            counterContainer.className = 'character-counter danger';
            tweetBtn.disabled = true;
        } else {
            const offset = circumference - (len / 280) * circumference;
            charProgress.style.strokeDashoffset = offset;
            tweetBtn.disabled = len === 0;
            
            if (len >= 250) {
                charProgress.style.stroke = 'var(--color-deprecation)';
                counterContainer.className = 'character-counter warning';
            } else {
                charProgress.style.stroke = 'var(--color-feature)';
                counterContainer.className = 'character-counter';
            }
        }
    }

    // --- ANNOTATIONS ACTION HANDLERS ---
    function handleNotesTextareaInput() {
        const text = personalNotesTextarea.value;
        const selectedId = appState.selectedUpdateId;
        if (!selectedId) return;
        
        if (text.trim()) {
            appState.notes[selectedId] = text;
            appendNoteBtn.style.display = 'block';
        } else {
            delete appState.notes[selectedId];
            appendNoteBtn.style.display = 'none';
        }
        
        saveNotes();
        
        // Live-update note snippet on the card on screen
        document.querySelectorAll(`.update-card[data-id="${selectedId}"]`).forEach(card => {
            let badge = card.querySelector('.card-note-badge');
            if (text.trim()) {
                if (!badge) {
                    badge = document.createElement('div');
                    badge.className = 'card-note-badge';
                    const contentDiv = card.querySelector('.card-content');
                    contentDiv.after(badge);
                }
                badge.innerHTML = `
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                    </svg>
                    <span class="card-note-text">${escapeHtml(text)}</span>
                `;
            } else {
                if (badge) {
                    badge.remove();
                }
            }
        });
    }

    // --- DATA EXPORT CONTROLLERS ---
    function exportToJSON() {
        const jsonStr = JSON.stringify(appState.filteredUpdates, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bigquery_updates_${appState.activeCategory}_export.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function exportToCSV() {
        const headers = ['Date', 'Category', 'Description', 'Link'];
        const rows = appState.filteredUpdates.map(u => {
            const cleanText = u.raw_text.replace(/"/g, '""');
            return [
                `"${u.date}"`,
                `"${u.category}"`,
                `"${cleanText}"`,
                `"${u.link}"`
            ].join(',');
        });
        
        const csvContent = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bigquery_updates_${appState.activeCategory}_export.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // --- EVENT LISTENERS ---
    refreshBtn.addEventListener('click', () => {
        fetchUpdates(true);
    });

    retryBtn.addEventListener('click', () => {
        fetchUpdates(true);
    });

    deselectBtn.addEventListener('click', deselectUpdate);

    searchInput.addEventListener('input', () => {
        appState.searchQuery = searchInput.value;
        clearSearchBtn.style.display = searchInput.value ? 'flex' : 'none';
        applyFiltersAndRender();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        appState.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        applyFiltersAndRender();
        searchInput.focus();
    });

    templateButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            templateButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            appState.selectedStyle = btn.dataset.style;
            updateTweetDraft();
        });
    });

    tweetTextarea.addEventListener('input', handleTextareaInput);

    tweetBtn.addEventListener('click', () => {
        const tweetText = tweetTextarea.value;
        if (!tweetText || tweetText.length > 280) return;
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        window.open(twitterIntentUrl, '_blank');
    });

    // Starred badge filter click handler
    const starredFilterBtn = document.getElementById('starred-filter-btn');
    starredFilterBtn.addEventListener('click', () => {
        handleCategoryFilterClick('starred', starredFilterBtn);
    });

    // Default 'All' filter click handler
    const filterAllBtn = categoryFilters.querySelector('[data-category="all"]');
    filterAllBtn.addEventListener('click', () => {
        handleCategoryFilterClick('all', filterAllBtn);
    });

    // Export triggers
    exportJsonBtn.addEventListener('click', exportToJSON);
    exportCsvBtn.addEventListener('click', exportToCSV);
    
    // Notes Event Listeners
    personalNotesTextarea.addEventListener('input', handleNotesTextareaInput);
    
    appendNoteBtn.addEventListener('click', () => {
        const noteText = personalNotesTextarea.value.trim();
        if (!noteText) return;
        
        const currentTweetText = tweetTextarea.value;
        const separator = currentTweetText.endsWith('\n') ? '' : '\n';
        
        // Append note at the end of tweet draft
        const newTweetText = `${currentTweetText}${separator}💡 Note: ${noteText}`;
        tweetTextarea.value = newTweetText;
        handleTextareaInput();
    });

    // Initialize application
    fetchUpdates(false);
});
