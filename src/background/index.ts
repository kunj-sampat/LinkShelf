import { getShelfData, saveLink, STORAGE_KEY } from '@/lib/storage';
import { filterAndSortLinks } from '@/lib/search';
import { normalizeUrl } from '@/lib/url';

const MENU_SAVE_PAGE = 'linkshelf-save-page';
const MENU_SAVE_LINK = 'linkshelf-save-link';
const MENU_OPEN_LIBRARY = 'linkshelf-open-library';

async function registerContextMenus(): Promise<void> {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_SAVE_PAGE,
      title: 'Save page to LinkShelf',
      contexts: ['page', 'selection'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      title: 'Save link to LinkShelf',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: 'linkshelf-separator',
      type: 'separator',
      contexts: ['page', 'link'],
    });
    chrome.contextMenus.create({
      id: MENU_OPEN_LIBRARY,
      title: 'Open LinkShelf Library',
      contexts: ['page', 'link', 'action'],
    });
  } catch (err) {
    console.warn('LinkShelf contextMenus setup error:', err);
  }
}

async function updateBadgeForTab(tabId: number, url?: string): Promise<void> {
  try {
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      return;
    }

    const data = await getShelfData();
    if (!data.settings.showBadgeOnSavedTab) {
      await chrome.action.setBadgeText({ tabId, text: '' });
      return;
    }

    const norm = normalizeUrl(url, data.settings);
    const isSaved = data.links.some((link) => link.normalizedUrl === norm);

    if (isSaved) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#1B4332' });
      await chrome.action.setBadgeTextColor({ tabId, color: '#F7F6F2' });
      await chrome.action.setBadgeText({ tabId, text: '✓' });
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch {
    // Ignore closed/transient tab errors
  }
}

async function refreshActiveTabBadge(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const activeTab = tabs[0];
    if (activeTab?.id !== undefined) {
      await updateBadgeForTab(activeTab.id, activeTab.url);
    }
  } catch {
    // Ignore
  }
}

function notifyUser(title: string, message: string): void {
  try {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title,
      message,
    });
  } catch {
    // Notifications are optional; badge feedback still works
  }
}

async function handleSaveFromTabOrUrl(params: {
  url: string;
  title: string;
  note?: string;
  faviconUrl?: string;
  tabId?: number;
}): Promise<void> {
  if (!params.url || (!params.url.startsWith('http://') && !params.url.startsWith('https://'))) {
    notifyUser('LinkShelf', 'Only web pages (http/https) can be saved via quick-save.');
    return;
  }

  const result = await saveLink({
    url: params.url,
    title: params.title || params.url,
    note: params.note ?? '',
    faviconUrl: params.faviconUrl,
  });

  if (params.tabId !== undefined) {
    await updateBadgeForTab(params.tabId, params.url);
  }

  if (result.wasDuplicate) {
    notifyUser(
      'Already on your LinkShelf',
      `"${result.link.title}" is already saved. Open LinkShelf to edit its note or tags.`
    );
  } else {
    notifyUser('Saved to LinkShelf', `"${result.link.title}" has been added to your shelf.`);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void registerContextMenus();
  void getShelfData();
  void refreshActiveTabBadge();
});

chrome.runtime.onStartup.addListener(() => {
  void registerContextMenus();
  void refreshActiveTabBadge();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_OPEN_LIBRARY) {
    void chrome.runtime.openOptionsPage();
    return;
  }

  if (info.menuItemId === MENU_SAVE_LINK && info.linkUrl) {
    void handleSaveFromTabOrUrl({
      url: info.linkUrl,
      title: info.selectionText?.trim() || info.linkUrl,
      note: info.selectionText ? `Saved from ${tab?.title || tab?.url || 'page'}` : '',
    });
    return;
  }

  if (info.menuItemId === MENU_SAVE_PAGE && tab?.url) {
    const selectedNote = info.selectionText?.trim()
      ? `“${info.selectionText.trim()}”`
      : '';
    void handleSaveFromTabOrUrl({
      url: tab.url,
      title: tab.title || tab.url,
      note: selectedNote,
      faviconUrl: tab.favIconUrl,
      tabId: tab.id,
    });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'quick-save-page') {
    void chrome.tabs.query({ active: true, lastFocusedWindow: true }).then((tabs) => {
      const tab = tabs[0];
      if (tab?.url) {
        return handleSaveFromTabOrUrl({
          url: tab.url,
          title: tab.title || tab.url,
          faviconUrl: tab.favIconUrl,
          tabId: tab.id,
        });
      }
    });
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  void chrome.tabs
    .get(activeInfo.tabId)
    .then((tab) => updateBadgeForTab(activeInfo.tabId, tab.url))
    .catch(() => undefined);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    void updateBadgeForTab(tabId, tab.url);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]) {
    void refreshActiveTabBadge();
  }
});

function escapeOmniboxXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(value: string, maxLen: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

if (chrome.omnibox) {
  chrome.omnibox.setDefaultSuggestion({
    description: 'Search LinkShelf <dim>(titles, URLs, notes, #tags)</dim>',
  });

  chrome.omnibox.onInputChanged.addListener((text, suggest) => {
    void getShelfData().then((data) => {
      const matches = filterAndSortLinks(data.links, {
        query: text,
        sortBy: 'newest',
      });

      const collectionMap = new Map(data.collections.map((c) => [c.id, c.name]));
      const seenContent = new Set<string>();
      const suggestions: chrome.omnibox.SuggestResult[] = [];

      for (const link of matches) {
        if (seenContent.has(link.url)) continue;
        seenContent.add(link.url);

        const titleXml = escapeOmniboxXml(truncateText(link.title || link.domain, 70));
        const noteSnippet = link.note.trim()
          ? ` — ${truncateText(link.note, 65)}`
          : '';
        const colName = link.collectionId ? collectionMap.get(link.collectionId) : undefined;
        const metaParts = [
          colName ? `[${colName}]` : '',
          link.tags.length > 0 ? link.tags.slice(0, 3).map((t) => `#${t}`).join(' ') : '',
        ].filter(Boolean);

        const metaXml = escapeOmniboxXml(
          [metaParts.join(' '), noteSnippet].filter(Boolean).join('')
        );
        const urlXml = escapeOmniboxXml(truncateText(link.domain, 40));

        suggestions.push({
          content: link.url,
          description: `<match>${titleXml}</match>${metaXml ? ` <dim>${metaXml}</dim>` : ''} · <url>${urlXml}</url>`,
        });

        if (suggestions.length >= 7) break;
      }

      suggest(suggestions);
    });
  });

  chrome.omnibox.onInputEntered.addListener((text, disposition) => {
    const trimmed = text.trim();
    const isDirectUrl =
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('file://') ||
      trimmed.startsWith('ftp://');

    const targetUrl = isDirectUrl
      ? trimmed
      : chrome.runtime.getURL(
          trimmed ? `options.html?q=${encodeURIComponent(trimmed)}` : 'options.html'
        );

    if (disposition === 'currentTab') {
      void chrome.tabs.update({ url: targetUrl });
    } else {
      void chrome.tabs.create({
        url: targetUrl,
        active: disposition === 'newForegroundTab',
      });
    }
  });
}
