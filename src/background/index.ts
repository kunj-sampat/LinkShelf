import { getShelfData, saveLink, STORAGE_KEY } from '@/lib/storage';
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
