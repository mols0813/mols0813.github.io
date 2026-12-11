(function () {
  'use strict';

  /* ---------------- 主题切换 ---------------- */
  var root = document.documentElement;
  var STORE_KEY = 'theme';

  function readStored() {
    try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; }
  }

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') {
      root.setAttribute('data-theme', theme);
    } else {
      root.removeAttribute('data-theme');
    }
  }

  applyTheme(readStored());

  var toggle = document.getElementById('theme-toggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var current = root.getAttribute('data-theme');
      if (!current) {
        current = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      var next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(STORE_KEY, next); } catch (e) {}
    });
  }

  /* ---------------- 工具函数 ---------------- */
  var MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

  function formatDate(iso) {
    if (!iso) return '';
    var parts = String(iso).split('-');
    if (parts.length < 3) return iso;
    return parts[0] + '-' + MONTHS[Number(parts[1]) - 1] + '-' + parts[2];
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function postHref(slug) {
    return 'post.html?p=' + encodeURIComponent(slug);
  }

  function loadPosts() {
    return fetch('posts/posts.json', { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : (data.posts || []);
        return list.slice().sort(function (a, b) {
          return String(b.date).localeCompare(String(a.date));
        });
      });
  }

  function showNotice(container, message) {
    if (!container) return;
    container.innerHTML = '';
    container.appendChild(el('p', 'notice', message));
  }

  /* ---------------- 首页：最近文章 ---------------- */
  var latestBox = document.getElementById('latest-posts');
  if (latestBox) {
    loadPosts().then(function (posts) {
      if (!posts.length) {
        latestBox.innerHTML = '';
        latestBox.appendChild(el('p', 'empty', '还没有文章。'));
        return;
      }
      var ul = el('ul', 'post-list');
      posts.slice(0, 5).forEach(function (post) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.className = 'post-link';
        a.href = postHref(post.slug);
        a.appendChild(el('span', 'date', formatDate(post.date)));
        a.appendChild(el('span', 'title', post.title));
        if (post.tags && post.tags.length) {
          a.appendChild(el('span', 'tag', post.tags[0]));
        }
        li.appendChild(a);
        ul.appendChild(li);
      });
      latestBox.innerHTML = '';
      latestBox.appendChild(ul);
    }).catch(function () {
      showNotice(latestBox, '文章列表加载失败。如果是本地预览，请在站点目录下运行 python -m http.server 再访问。');
    });
  }

  /* ---------------- 博客页：按年份归档 ---------------- */
  var archiveBox = document.getElementById('archive');
  if (archiveBox) {
    loadPosts().then(function (posts) {
      if (!posts.length) {
        archiveBox.innerHTML = '';
        archiveBox.appendChild(el('p', 'empty', '还没有文章。'));
        return;
      }
      var frag = document.createDocumentFragment();
      var currentYear = null;
      var ul = null;

      posts.forEach(function (post) {
        var year = String(post.date).slice(0, 4);
        if (year !== currentYear) {
          currentYear = year;
          frag.appendChild(el('p', 'year-label', year));
          ul = el('ul', 'post-list');
          frag.appendChild(ul);
        }
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.className = 'post-link';
        a.href = postHref(post.slug);
        a.appendChild(el('span', 'date', formatDate(post.date)));
        a.appendChild(el('span', 'title', post.title));
        if (post.tags && post.tags.length) {
          a.appendChild(el('span', 'tag', post.tags.join(' · ')));
        }
        li.appendChild(a);
        ul.appendChild(li);
      });

      archiveBox.innerHTML = '';
      archiveBox.appendChild(frag);
    }).catch(function () {
      showNotice(archiveBox, '文章列表加载失败。如果是本地预览，请在站点目录下运行 python -m http.server 再访问。');
    });
  }

  /* ---------------- 文章页 ---------------- */
  function buildPostNav(posts, slug) {
    var box = document.getElementById('post-nav');
    if (!box || !posts.length) return;

    var index = -1;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].slug === slug) { index = i; break; }
    }
    if (index < 0) return;

    var newer = index > 0 ? posts[index - 1] : null;
    var older = index < posts.length - 1 ? posts[index + 1] : null;

    function make(post, label, cls) {
      var a = document.createElement('a');
      a.href = postHref(post.slug);
      a.className = cls;
      a.appendChild(el('span', 'label', label));
      a.appendChild(el('span', 'name', post.title));
      return a;
    }

    if (newer) box.appendChild(make(newer, '← 更新的一篇', 'prev'));
    if (older) box.appendChild(make(older, '更早的一篇 →', 'next'));
  }

  var articleBody = document.getElementById('article-body');
  if (articleBody) {
    var slug = new URLSearchParams(location.search).get('p');
    var titleBox = document.getElementById('article-title');
    var dateBox = document.getElementById('article-date');
    var tagBox = document.getElementById('article-tags');

    function fail(message) {
      articleBody.innerHTML = '';
      articleBody.appendChild(el('p', 'notice', message));
    }

    if (!slug || !/^[a-z0-9\-_]+$/i.test(slug)) {
      fail('没有找到这篇文章。');
      if (titleBox) titleBox.textContent = '文章不存在';
    } else {
      Promise.all([
        fetch('posts/' + slug + '.md', { cache: 'no-cache' }),
        loadPosts().catch(function () { return []; })
      ]).then(function (results) {
        var res = results[0];
        var meta = (results[1] || []).filter(function (p) { return p.slug === slug; })[0];
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text().then(function (text) {
          return { text: text, meta: meta };
        });
      }).then(function (data) {
        var text = data.text;
        var meta = data.meta || {};

        if (meta.title && titleBox) titleBox.textContent = meta.title;
        if (meta.date && dateBox) dateBox.textContent = formatDate(meta.date);
        if (meta.tags && meta.tags.length && tagBox) {
          tagBox.textContent = meta.tags.join(' · ');
        }

        if (typeof window.marked === 'undefined') {
          articleBody.innerHTML = '';
          articleBody.appendChild(el('p', 'notice', 'Markdown 渲染脚本没有加载成功，下面是原始内容：'));
          var pre = el('pre');
          pre.appendChild(el('code', null, text));
          articleBody.appendChild(pre);
          return;
        }

        window.marked.setOptions({ breaks: false, gfm: true });
        articleBody.innerHTML = window.marked.parse(text);

        var firstHeading = articleBody.querySelector('h1');
        if (firstHeading && !meta.title && titleBox) {
          titleBox.textContent = firstHeading.textContent;
          firstHeading.remove();
        }

        document.title = (titleBox ? titleBox.textContent : '文章') + ' · 龙鱼舞';

        if (window.hljs) {
          Array.prototype.forEach.call(articleBody.querySelectorAll('pre code'), function (block) {
            try { window.hljs.highlightElement(block); } catch (e) {}
          });
        }

        buildPostNav(results[1] || [], slug);
        buildToc();
      }).catch(function () {
        fail('文章加载失败。请检查 posts/' + slug + '.md 是否存在。');
      });
    }
  }
  /* ---------------- 文章目录（TOC） ---------------- */
  var tocBox = document.getElementById('toc');

  function buildToc() {
    if (!tocBox || !articleBody) return;
    var headings = articleBody.querySelectorAll('h2, h3');
    if (headings.length < 2) return;
    var body = document.getElementById('toc-body');
    if (!body) return;

    var used = {};
    var frag = document.createDocumentFragment();
    Array.prototype.forEach.call(headings, function (h, i) {
      if (!h.id) {
        var base = h.textContent.trim().replace(/\s+/g, '-').toLowerCase() || ('section-' + (i + 1));
        var id = base;
        var n = 2;
        while (used[id]) { id = base + '-' + n; n++; }
        h.id = id;
      }
      used[h.id] = true;
      var a = el('a', 'toc-item toc-' + h.tagName.toLowerCase(), h.textContent);
      a.href = '#' + h.id;
      frag.appendChild(a);
    });

    body.innerHTML = '';
    body.appendChild(frag);
    tocBox.hidden = false;
    setupTocSpy(headings);
  }

  function setupTocSpy(headings) {
    if (!('IntersectionObserver' in window)) return;
    var body = document.getElementById('toc-body');
    var items = body ? body.querySelectorAll('.toc-item') : [];
    if (!items.length) return;

    var ratios = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        ratios[en.target.id] = en.isIntersecting ? en.intersectionRatio : 0;
      });
      var bestId = null;
      var best = 0;
      Object.keys(ratios).forEach(function (id) {
        if (ratios[id] > best) { best = ratios[id]; bestId = id; }
      });
      if (!bestId) return;
      Array.prototype.forEach.call(items, function (it) {
        it.classList.toggle('active', it.getAttribute('href') === '#' + bestId);
      });
    }, { rootMargin: '-72px 0px -55% 0px', threshold: [0, 0.25, 0.5, 1] });

    Array.prototype.forEach.call(headings, function (h) { io.observe(h); });
  }

  if (tocBox) {
    var tocToggle = document.getElementById('toc-toggle');
    if (tocToggle) {
      tocToggle.addEventListener('click', function () {
        var open = tocBox.classList.toggle('open');
        tocToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    tocBox.addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('.toc-item') : null;
      if (item && window.matchMedia('(max-width: 1080px)').matches) {
        tocBox.classList.remove('open');
        var t = document.getElementById('toc-toggle');
        if (t) t.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------------- 导航页渲染 ---------------- */
  var navGroupsBox = document.getElementById('nav-groups');
  if (navGroupsBox) {
    try {
      var dataNode = document.getElementById('nav-data');
      var navData = JSON.parse((dataNode && dataNode.textContent) || '{}');
      var groups = Array.isArray(navData.groups) ? navData.groups : [];

      if (!groups.length) {
        navGroupsBox.appendChild(el('p', 'empty', '还没有添加任何链接。'));
      } else {
        var navFrag = document.createDocumentFragment();
        groups.forEach(function (group) {
          if (!group || !Array.isArray(group.links) || !group.links.length) return;
          navFrag.appendChild(el('p', 'year-label', group.name || '链接'));
          var ul = el('ul', 'nav-cards');
          group.links.forEach(function (link) {
            if (!link || !link.url) return;
            var a = el('a', 'nav-card');
            a.href = link.url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.appendChild(el('span', 'nav-card-name', link.name || link.url));
            if (link.desc) a.appendChild(el('span', 'nav-card-desc', link.desc));
            var li = document.createElement('li');
            li.appendChild(a);
            ul.appendChild(li);
          });
          navFrag.appendChild(ul);
        });
        navGroupsBox.innerHTML = '';
        navGroupsBox.appendChild(navFrag);
      }
    } catch (e) {
      navGroupsBox.innerHTML = '';
      navGroupsBox.appendChild(el('p', 'notice', '导航数据解析失败，请检查 links.html 里的 nav-data。'));
    }
  }
})();
