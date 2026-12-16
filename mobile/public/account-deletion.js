// Fills the support contacts on account-deletion.html from GET /api/v1/app-config, so the page
// always shows the contacts the owner set in the admin panel. No inline script: the CSP allows
// scripts from this site only.
(function () {
  let meta = document.querySelector('meta[name="api-url"]');
  let api = meta && meta.content && meta.content.indexOf('%') === -1 ? meta.content : '';
  if (!api) return;

  function item(label, href, text) {
    let li = document.createElement('li');
    li.appendChild(document.createTextNode(label + ': '));
    let a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    li.appendChild(a);
    return li;
  }

  fetch(api.replace(/\/$/, '') + '/api/v1/app-config', { headers: { Accept: 'application/json' } })
    .then(function (r) {
      return r.ok ? r.json() : null;
    })
    .then(function (config) {
      let support = config && config.support;
      if (!support) return;
      document.querySelectorAll('[data-contacts]').forEach(function (list) {
        if (support.email) {
          let subject = encodeURIComponent('Delete my account');
          list.appendChild(
            item('Email', 'mailto:' + support.email + '?subject=' + subject, support.email),
          );
        }
        if (support.whatsApp) {
          list.appendChild(
            item(
              'WhatsApp',
              'https://wa.me/' + support.whatsApp.replace(/\D/g, ''),
              support.whatsApp,
            ),
          );
        }
        if (support.phone) list.appendChild(item('Phone', 'tel:' + support.phone, support.phone));
      });
    })
    .catch(function () {
      // Offline or API down: the in-app route above still works.
    });
})();
