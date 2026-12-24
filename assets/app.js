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
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function postHref(slug) {
    return 'post.html?p=' + encodeURIComponent(slug);
  }

  function formatDate(iso) {
    if (!iso) return '';
    return String(iso);
  }

  function fetchRetry(url, tries) {
    var left = tries || 3;
    function attempt() {
      return fetch(url, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res;
      }).catch(function (err) {
        if (left <= 1) throw err;
        left -= 1;
        return new Promise(function (resolve) {
          setTimeout(resolve, (tries - left) * 500);
        }).then(attempt);
      });
    }
    return attempt();
  }

  function loadJSON(url) {
    return fetchRetry(url).then(function (res) { return res.json(); });
  }

  function loadPosts() {
    return loadJSON('posts/posts.json').then(function (data) {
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
      posts.slice(0, 4).forEach(function (post) {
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
      showNotice(latestBox, '文章列表加载失败。如果是本地预览，请在站点目录下运行 preview.bat 再访问。');
    });
  }

  /* ---------------- 首页：精选项目 ---------------- */
  var featuredBox = document.getElementById('featured-projects');
  if (featuredBox) {
    loadJSON('data/projects.json').then(function (data) {
      var projects = (data.projects || []).filter(function (p) { return p.featured; });
      if (!projects.length) {
        featuredBox.innerHTML = '';
        featuredBox.appendChild(el('p', 'empty', '还没有添加项目。'));
        return;
      }
      var ul = el('ul', 'projects');
      projects.forEach(function (p) {
        var li = document.createElement('li');
        if (p.repo) {
          var a = el('a', 'project-name', p.name);
          a.href = p.repo;
          a.target = '_blank';
          a.rel = 'noopener';
          li.appendChild(a);
        } else {
          li.appendChild(el('span', 'project-name', p.name));
        }
        li.appendChild(el('p', 'project-desc', p.desc || ''));
        ul.appendChild(li);
      });
      featuredBox.innerHTML = '';
      featuredBox.appendChild(ul);
    }).catch(function () {
      showNotice(featuredBox, '项目数据加载失败。');
    });
  }

  /* ---------------- 博客页：归档 + 标签筛选 ---------------- */
  var archiveBox = document.getElementById('archive');
  if (archiveBox) {
    loadPosts().then(function (posts) {
      var tagBar = document.getElementById('tag-filter');
      var allTags = [];
      posts.forEach(function (p) {
        (p.tags || []).forEach(function (t) {
          if (allTags.indexOf(t) < 0) allTags.push(t);
        });
      });
      allTags.sort();

      var activeTag = null;

      function render() {
        var list = activeTag
          ? posts.filter(function (p) { return (p.tags || []).indexOf(activeTag) >= 0; })
          : posts;
        archiveBox.innerHTML = '';

        if (!list.length) {
          archiveBox.appendChild(el('p', 'empty', '这个标签下还没有文章。'));
          return;
        }

        var frag = document.createDocumentFragment();
        var currentYear = null;
        var ul = null;

        list.forEach(function (post) {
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

        archiveBox.appendChild(frag);
      }

      if (tagBar && allTags.length) {
        tagBar.innerHTML = '';
        var mkBtn = function (label, tag) {
          var b = el('button', 'filter-chip', label);
          b.type = 'button';
          b.addEventListener('click', function () {
            activeTag = (activeTag === tag) ? null : tag;
            Array.prototype.forEach.call(tagBar.querySelectorAll('.filter-chip'), function (c) {
              c.classList.toggle('active', c.getAttribute('data-tag') === activeTag);
            });
            render();
          });
          return b;
        };
        tagBar.appendChild(mkBtn('全部', null));
        allTags.forEach(function (t) {
          var b = mkBtn(t, t);
          b.setAttribute('data-tag', t);
          tagBar.appendChild(b);
        });
      }

      render();
    }).catch(function () {
      showNotice(archiveBox, '文章列表加载失败。如果是本地预览，请在站点目录下运行 preview.bat 再访问。');
    });
  }

  /* ---------------- 文章页 ---------------- */
  var articleBody = document.getElementById('article-body');
  var tocBox = document.getElementById('toc');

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
        fetchRetry('posts/' + slug + '.md'),
        loadPosts().catch(function () { return []; })
      ]).then(function (results) {
        var res = results[0];
        var meta = (results[1] || []).filter(function (p) { return p.slug === slug; })[0];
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

        document.title = (titleBox ? titleBox.textContent : '文章') + ' · Jade Wu';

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

  /* ---------------- 工具箱 ---------------- */
  var toolsBox = document.getElementById('tools-groups');
  if (toolsBox) {
    var toolsFallback = document.getElementById('tools-data');
    var toolsPromise = loadJSON('data/tools.json').catch(function () {
      // 服务端不可用时用页面内嵌数据兜底
      if (!toolsFallback) throw new Error('工具数据加载失败');
      return JSON.parse(toolsFallback.textContent);
    });
    toolsPromise.then(function (data) {
      var groups = data.groups || [];
      toolsBox.innerHTML = '';
      if (!groups.length) {
        toolsBox.appendChild(el('p', 'empty', '还没有添加工具。'));
        return;
      }
      var frag = document.createDocumentFragment();
      groups.forEach(function (group) {
        if (!group || !group.tools || !group.tools.length) return;
        var head = el('div', 'tools-group-head');
        var hrow = el('div', 'tools-group-row');
        hrow.appendChild(iconBadge(group.icon || group.tools[0].icon || 'tool'));
        var htext = el('div', 'tools-group-text');
        htext.appendChild(el('h2', 'tools-group-title', group.name || '工具'));
        htext.appendChild(el('p', 'tools-group-desc', group.desc || ''));
        hrow.appendChild(htext);
        hrow.appendChild(el('span', 'tools-group-count', group.tools.length + ' 个'));
        head.appendChild(hrow);
        frag.appendChild(head);

        var ul = el('ul', 'tool-cards');
        group.tools.forEach(function (t) {
          var li = document.createElement('li');
          li.className = 'tool-card';

          var top = el('div', 'tool-card-top');
          top.appendChild(iconBadge(t.icon || 'tool'));
          var ttext = el('div', 'tool-card-title-wrap');
          ttext.appendChild(el('span', 'tool-card-name', t.name || ''));
          if (t.desc) ttext.appendChild(el('span', 'tool-card-desc', t.desc));
          top.appendChild(ttext);
          if (t.featured) top.appendChild(el('span', 'tool-flag', '常用'));
          li.appendChild(top);

          if (t.tags && t.tags.length) {
            var chips = el('div', 'tool-tags');
            t.tags.forEach(function (x) { chips.appendChild(el('span', 'chip', x)); });
            li.appendChild(chips);
          }

          if (t.note) li.appendChild(el('p', 'tool-card-note', t.note));

          if (t.file) {
            var acts = el('div', 'tool-card-actions');
            var dl = el('a', 'btn-download', '↓ 下载 ' + fileName(t.file));
            dl.href = t.file;
            dl.setAttribute('download', '');
            acts.appendChild(dl);
            acts.appendChild(el('code', 'tool-file-path', t.file));
            li.appendChild(acts);
          }

          ul.appendChild(li);
        });
        frag.appendChild(ul);
      });
      toolsBox.appendChild(frag);
    }).catch(function () {
      showNotice(toolsBox, '工具数据加载失败。');
    });
  }

  /* 工具图标（内联 SVG，避免额外请求） */
  var TOOL_ICONS = {
    flash: '<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z"/>',
    shield: '<path d="M12 2 4 5.5V11c0 5 3.4 9.2 8 11 4.6-1.8 8-6 8-11V5.5L12 2Z"/><path d="m8.5 11.5 2.5 2.5 4.5-5"/>',
    terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m6.5 9 3 3-3 3M13 15h4"/>',
    monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8.5 21h7M12 17v4"/>',
    chart: '<path d="M3 20h18"/><path d="M6 20V11M11 20V5M16 20v-6M21 20v-9"/>',
    chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    tool: '<path d="M14.5 3.5a5 5 0 0 0-6.2 6.6L3 15.4 6.6 19l5.3-5.3a5 5 0 0 0 6.6-6.2L15.6 10 12 9l-1-3.6 3.5-1.9Z"/>'
  };

  function iconBadge(kind) {
    var span = document.createElement('span');
    span.className = 'tool-icon tool-icon-' + (TOOL_ICONS[kind] ? kind : 'tool');
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + (TOOL_ICONS[kind] || TOOL_ICONS.tool) + '</svg>';
    return span;
  }

  function fileName(path) {
    return String(path).split('/').pop();
  }

  /* ---------------- 项目页 ---------------- */
  var projectsBox = document.getElementById('projects-list');
  if (projectsBox) {
    loadJSON('data/projects.json').then(function (data) {
      var projects = data.projects || [];
      if (!projects.length) {
        projectsBox.innerHTML = '';
        projectsBox.appendChild(el('p', 'empty', '还没有添加项目。'));
        return;
      }
      var ul = el('ul', 'project-cards');
      projects.forEach(function (p) {
        var li = document.createElement('li');
        li.className = 'project-card';

        var head = el('div', 'project-card-head');
        if (p.repo) {
          var a = el('a', 'project-card-name', p.name);
          a.href = p.repo;
          a.target = '_blank';
          a.rel = 'noopener';
          head.appendChild(a);
        } else {
          head.appendChild(el('span', 'project-card-name', p.name));
        }
        if (p.status) head.appendChild(el('span', 'project-status', p.status));
        li.appendChild(head);

        if (p.desc) li.appendChild(el('p', 'project-card-desc', p.desc));

        if (p.stack && p.stack.length) {
          var chips = el('div', 'project-stack');
          p.stack.forEach(function (s) { chips.appendChild(el('span', 'chip', s)); });
          li.appendChild(chips);
        }

        ul.appendChild(li);
      });
      projectsBox.innerHTML = '';
      projectsBox.appendChild(ul);
    }).catch(function () {
      showNotice(projectsBox, '项目数据加载失败。');
    });
  }

  /* ---------------- 知识库页 ---------------- */
  var skillsBox = document.getElementById('skills-list');
  var kbBox = document.getElementById('kb-list');
  var roadmapBox = document.getElementById('roadmap-list');
  if (skillsBox || kbBox || roadmapBox) {
    var statusInfo = {
      solid:    { label: '已掌握', cls: 'st-solid' },
      learning: { label: '在学',   cls: 'st-learning' },
      todo:     { label: '待补',   cls: 'st-todo' }
    };

    function loadRoadmap() {
      if (!roadmapBox) return Promise.resolve();
      return loadJSON('data/roadmap.json').then(function (rm) {
        roadmapBox.innerHTML = '';

        /* JD 对照表 */
        if (rm.guiding && rm.guiding.length) {
          var guide = el('div', 'guide-table-wrap');
          var gtable = el('table', 'guide-table');
          var ghead = el('thead');
          var ghr = el('tr');
          ['岗位要求', '我的现状', '状态'].forEach(function (h) { ghr.appendChild(el('th', null, h)); });
          ghead.appendChild(ghr);
          gtable.appendChild(ghead);
          var gbody = el('tbody');
          rm.guiding.forEach(function (g) {
            var tr = el('tr');
            tr.appendChild(el('td', null, g.jd));
            tr.appendChild(el('td', null, g.mine));
            var st = statusInfo[g.status] || statusInfo.todo;
            tr.appendChild(el('td', st.cls, st.label));
            gbody.appendChild(tr);
          });
          gtable.appendChild(gbody);
          guide.appendChild(gtable);
          roadmapBox.appendChild(guide);
        }

        /* 阶段计划 */
        (rm.phases || []).forEach(function (phase) {
          roadmapBox.appendChild(el('p', 'year-label', phase.name));
          var ul = el('ul', 'plan-list');
          (phase.items || []).forEach(function (item) {
            var li = el('li', 'plan-item' + (item.done ? ' done' : ''));
            var box = el('span', 'plan-check', item.done ? '✓' : '');
            li.appendChild(box);
            li.appendChild(el('span', 'plan-text', item.text));
            ul.appendChild(li);
          });
          roadmapBox.appendChild(ul);
        });

        if (rm.goal) {
          var note = el('p', 'notice', rm.goal);
          roadmapBox.insertBefore(note, roadmapBox.firstChild);
        }
      }).catch(function () {
        showNotice(roadmapBox, '路线图数据加载失败。');
      });
    }

    loadRoadmap();

    loadJSON('data/knowledge.json').then(function (data) {
      /* 技能栈：按 JSON 顺序渲染（拖拽排序直接生效），域作为标签标注 */
      if (skillsBox) {
        var DOMAINS = {
          measure:  { name: '测量域', icon: '🎯' },
          embedded: { name: '嵌入式域', icon: '🔧' },
          hetero:   { name: '异构域', icon: '🌉' },
          system:   { name: '系统域', icon: '🛠' }
        };
        var LAYERS = ['原理', '设计', '实现', '验证'];
        var order = ['measure', 'embedded', 'hetero', 'system'];
        skillsBox.innerHTML = '';

        var counts = { solid: 0, learning: 0, todo: 0 };
        (data.skills || []).forEach(function (s) { counts[s.status] = (counts[s.status] || 0) + 1; });
        var stat = el('div', 'skill-stat');
        stat.appendChild(el('span', 'st-solid', '● 已掌握 ' + (counts.solid || 0)));
        stat.appendChild(el('span', 'st-learning', '◐ 在学 ' + (counts.learning || 0)));
        stat.appendChild(el('span', 'st-todo', '○ 待补 ' + (counts.todo || 0)));
        skillsBox.appendChild(stat);

        var ul = el('ul', 'skill-list');
        (data.skills || []).forEach(function (s) {
          var li = el('li', 'skill');
          var head = el('div', 'skill-head');
          head.appendChild(el('span', 'skill-name', s.name));
          if (s.domain && DOMAINS[s.domain]) {
            head.appendChild(el('span', 'domain-tag', DOMAINS[s.domain].icon + ' ' + DOMAINS[s.domain].name));
          }
          if (s.layer != null) head.appendChild(el('span', 'layer-badge', LAYERS[Math.min(3, s.layer)] + '层'));
          var st = statusInfo[s.status] || statusInfo.todo;
          head.appendChild(el('span', 'skill-status ' + st.cls, st.label));
          if (s.note) head.appendChild(el('span', 'skill-note', s.note));
          li.appendChild(head);
          var bar = el('div', 'skill-bar');
          var fill = el('div', 'skill-bar-fill');
          fill.style.width = Math.max(0, Math.min(5, s.level)) * 20 + '%';
          bar.appendChild(fill);
          li.appendChild(bar);
          ul.appendChild(li);
        });
        skillsBox.appendChild(ul);
      }

      /* 知识条目：前端检索 */
      if (kbBox) {
        var entries = data.entries || [];
        var postSlugs = {};   // 已有文章 slug 集合，用于过滤失效的关联链接
        loadPosts().then(function (list) {
          list.forEach(function (p) { postSlugs[p.slug] = true; });
          render();
        }).catch(function () { render(); });
        var input = document.getElementById('kb-search');
        var countBox = document.getElementById('kb-count');
        var allTagBox = document.getElementById('kb-tags');
        var activeTag = null;
        var query = '';

        function render() {
          var list = entries.filter(function (en) {
            var okTag = !activeTag || en.domain === activeTag || (en.tags || []).indexOf(activeTag) >= 0;
            var text = (en.title + ' ' + (en.tags || []).join(' ') + ' ' + en.summary + ' ' + (en.answer || '') + ' ' + (en.anchor || '') + ' ' + (en.next || '')).toLowerCase();
            var okQuery = !query || text.indexOf(query) >= 0;
            return okTag && okQuery;
          });

          kbBox.innerHTML = '';
          if (countBox) {
            countBox.textContent = query || activeTag
              ? '匹配 ' + list.length + ' / ' + entries.length + ' 条'
              : '共 ' + entries.length + ' 条';
          }

          if (!list.length) {
            kbBox.appendChild(el('p', 'empty', '没有匹配的知识条目，换个关键词试试。'));
            return;
          }

          var ul = el('ul', 'kb-cards');
          list.forEach(function (en) {
            var li = document.createElement('li');
            li.className = 'kb-card' + (en.status ? ' kb-' + en.status : '');
            var head = el('div', 'kb-card-head');
            var st = statusInfo[en.status] || statusInfo.todo;
            head.appendChild(el('span', 'kb-card-status ' + st.cls, st.label));
            head.appendChild(el('span', 'kb-card-title', en.title));
            li.appendChild(head);

            var meta = el('div', 'kb-card-meta');
            if (en.domain) {
              var dn = { measure: '🎯 测量', embedded: '🔧 嵌入式', hetero: '🌉 异构', system: '🛠 系统' }[en.domain] || en.domain;
              meta.appendChild(el('span', 'meta-item', dn));
            }
            if (en.layer != null) {
              meta.appendChild(el('span', 'meta-item', ['原理', '设计', '实现', '验证'][Math.min(3, en.layer)] + '层'));
            }
            if (meta.childNodes.length) li.appendChild(meta);

            if (en.answer) li.appendChild(el('p', 'kb-card-body', en.answer));
            else li.appendChild(el('p', 'kb-card-body kb-open', '（还没答上来——这就是当前的模糊点）'));

            if (en.anchor) {
              var an = el('p', 'kb-card-anchor');
              an.appendChild(el('span', 'anchor-label', '锚：'));
              an.appendChild(document.createTextNode(en.anchor));
              li.appendChild(an);
            }
            if (en.next) {
              var nx = el('p', 'kb-card-next');
              nx.appendChild(el('span', 'next-label', '下一步实验：'));
              nx.appendChild(document.createTextNode(en.next));
              li.appendChild(nx);
            }
            if (en.link && String(en.link).indexOf('post:') === 0) {
              var slug = String(en.link).slice(5);
              // 文章已删除时不显示死链
              if (!postSlugs[slug]) {
                li.appendChild(el('span', 'kb-card-deadlink', '关联文章已删除'));
              } else {
                var a = el('a', 'kb-card-link', '相关文章 →');
                a.href = postHref(slug);
                li.appendChild(a);
              }
            }
            ul.appendChild(li);
          });
          kbBox.appendChild(ul);
        }

        if (input) {
          input.addEventListener('input', function () {
            query = input.value.trim().toLowerCase();
            render();
          });
        }

        if (allTagBox) {
          var DOM_TAGS = [
            { key: 'measure', label: '🎯 测量域' },
            { key: 'embedded', label: '🔧 嵌入式域' },
            { key: 'hetero', label: '🌉 异构域' },
            { key: 'system', label: '🛠 系统域' }
          ];
          allTagBox.innerHTML = '';
          DOM_TAGS.forEach(function (t) {
            var n = entries.filter(function (en) { return en.domain === t.key; }).length;
            if (!n) return;
            var b = el('button', 'filter-chip', t.label + ' ' + n);
            b.type = 'button';
            b.setAttribute('data-tag', t.key);
            b.addEventListener('click', function () {
              activeTag = (activeTag === t.key) ? null : t.key;
              Array.prototype.forEach.call(allTagBox.querySelectorAll('.filter-chip'), function (c) {
                c.classList.toggle('active', c.getAttribute('data-tag') === activeTag);
              });
              render();
            });
            allTagBox.appendChild(b);
          });
          var statusChips = [
            { key: 'learning', label: '◐ 在学' },
            { key: 'todo', label: '○ 待补' }
          ];
          statusChips.forEach(function (t) {
            var n = entries.filter(function (en) { return en.status === t.key; }).length;
            if (!n) return;
            var b = el('button', 'filter-chip chip-status', t.label + ' ' + n);
            b.type = 'button';
            b.setAttribute('data-tag', 'status:' + t.key);
            b.addEventListener('click', function () {
              var key = 'status:' + t.key;
              activeTag = (activeTag === key) ? null : t.key;
              Array.prototype.forEach.call(allTagBox.querySelectorAll('.filter-chip'), function (c) {
                c.classList.toggle('active', c.getAttribute('data-tag') === key && activeTag);
              });
              render();
            });
            allTagBox.appendChild(b);
          });
        }

        render();
      }
    }).catch(function () {
      if (skillsBox) showNotice(skillsBox, '知识库数据加载失败。');
      if (kbBox) showNotice(kbBox, '知识库数据加载失败。');
    });
  }
})();
