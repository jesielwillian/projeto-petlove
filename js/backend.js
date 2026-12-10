/* Integração PetLove API. O servidor recalcula preços, descontos e totais. */
(() => {
  const API = "/api";
  const request = async (path, options = {}) => {
    const response = await fetch(API + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error || "Não foi possível concluir a operação.");
    return data;
  };
  const formData = (form) => Object.fromEntries(new FormData(form).entries());
  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  // Converte apenas **negrito** em <strong>. Todo o conteúdo é escapado antes,
  // para impedir que HTML enviado pela resposta seja executado no navegador.
  const renderBotMessage = (value) =>
    escapeHtml(value)
      .replace(/\*\*(?!\s)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");

  document.addEventListener("DOMContentLoaded", () => {
    // Retorno do Mercado Pago: a confirmação visual só acontece após o servidor
    // consultar o status real do pedido, atualizado pelo webhook assinado.
    const resultModal = document.querySelector("#payment-result");
    if (resultModal) {
      const resultTitle = document.querySelector("#payment-result-title");
      const resultMessage = document.querySelector("#payment-result-message");
      const resultMark = document.querySelector("#payment-result-mark");
      const resultOrder = document.querySelector("#payment-result-order");
      const resultTrack = document.querySelector("#payment-result-track");
      const params = new URLSearchParams(location.search);
      const returnStatus = params.get("payment");
      const orderCode = String(params.get("order") || "").trim().toUpperCase();
      const openResult = () => {
        resultModal.classList.add("is-visible");
        resultModal.setAttribute("aria-hidden", "false");
        document.body.classList.add("payment-result-open");
      };
      const closeResult = () => {
        resultModal.classList.remove("is-visible");
        resultModal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("payment-result-open");
      };
      resultModal.querySelectorAll("[data-result-close]").forEach((button) => button.addEventListener("click", closeResult));
      document.addEventListener("keydown", (event) => { if (event.key === "Escape" && resultModal.classList.contains("is-visible")) closeResult(); });
      const showResult = (kind, title, message) => {
        resultModal.dataset.state = kind;
        resultTitle.textContent = title;
        resultMessage.textContent = message;
        resultMark.innerHTML = kind === "success"
          ? '<i class="fa-solid fa-check" aria-hidden="true"></i>'
          : kind === "failure"
            ? '<i class="fa-solid fa-heart-crack" aria-hidden="true"></i>'
            : kind === "checking"
              ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>'
              : '<i class="fa-solid fa-clock" aria-hidden="true"></i>';
        if (orderCode) {
          resultOrder.hidden = false;
          resultOrder.textContent = `Pedido ${orderCode}`;
          resultTrack.href = `rastreio.html?code=${encodeURIComponent(orderCode)}`;
        }
        openResult();
      };
      if (returnStatus === "success" || returnStatus === "failure" || returnStatus === "pending") {
        // Evita reabrir o modal ao atualizar a página; a decisão usa o status verificado no servidor.
        history.replaceState({}, document.title, location.pathname + location.hash);
        if (!orderCode) {
          const fallback = returnStatus === "failure" ? "failure" : "pending";
          showResult(fallback, fallback === "failure" ? "Pagamento não aprovado" : "Pagamento em análise", "Não recebemos o código do pedido no retorno. Consulte o pedido pelo rastreamento ou fale com a equipe PetLove para confirmar o status.");
        } else {
          showResult("checking", "Só mais um instante!", "Estamos confirmando seu pagamento com o Mercado Pago. Esta etapa pode levar alguns segundos.");
          (async () => {
            for (let attempt = 0; attempt < 12; attempt += 1) {
              try {
                const order = await request(`/orders/${encodeURIComponent(orderCode)}/payment-status`);
                if (order.paymentStatus === "paid") {
                  showResult("success", "Compra finalizada com sucesso!", "Oba! Seu pagamento foi aprovado e seu pedido já está confirmado. Obrigado por escolher a PetLove — agora é só preparar muitos carinhos para seu pet!");
                  return;
                }
                if (["failed", "refunded"].includes(order.paymentStatus)) {
                  showResult("failure", "Pagamento não aprovado", "O Mercado Pago informou que este pagamento não foi aprovado. Seu pedido não foi confirmado. Se houve alguma cobrança, confira o extrato ou fale com o Mercado Pago.");
                  return;
                }
              } catch (error) {
                // Uma falha momentânea de consulta não deve ser interpretada como aprovação.
              }
              await new Promise((resolve) => setTimeout(resolve, 1500));
            }
            if (returnStatus === "failure") {
              showResult("failure", "Pagamento não aprovado", "O Mercado Pago retornou uma tentativa não aprovada. Confira o status atualizado do pedido antes de tentar novamente.");
            } else {
              showResult("pending", "Estamos aguardando a confirmação", "O retorno do Mercado Pago chegou, mas a confirmação do pagamento ainda não apareceu para a loja. Não se preocupe: consulte novamente em instantes pelo rastreamento do pedido.");
            }
          })();
        }
      }
    }

    // PetBot: mantém o chat existente e usa Gemini no servidor.
    const botHistory = [];
    window.botReply = async (message) => {
      const body = document.querySelector("#chat-body");
      if (!body) return;

      const user = document.createElement("div");
      user.className = "msg me";
      user.textContent = message;
      body.append(user);

      const waiting = document.createElement("div");
      waiting.className = "msg";
      waiting.textContent = "PetBot está digitando…";
      body.append(waiting);
      body.scrollTop = body.scrollHeight;

      try {
        const data = await request("/bot", {
          method: "POST",
          body: JSON.stringify({
            message,
            history: botHistory.slice(-10),
          }),
        });

        const reply = String(
          data.reply || "Desculpe, não consegui responder agora.",
        );

        waiting.innerHTML = renderBotMessage(reply);
        botHistory.push({ role: "user", text: message });
        botHistory.push({ role: "model", text: reply });
        if (botHistory.length > 10) botHistory.splice(0, botHistory.length - 10);
      } catch (error) {
        waiting.textContent =
          error?.message ||
          "Não consegui responder agora. Tente novamente em instantes.";
      }

      body.scrollTop = body.scrollHeight;
    };

    // Formulário de contato persistido no banco.
    const contact = document.querySelector("#contact-form");
    if (contact)
      contact.onsubmit = async (e) => {
        e.preventDefault();
        const data = formData(contact);
        const payload = {
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.message,
        };
        const submit = contact.querySelector(
          "button[type=submit],button:not([type])",
        );
        if (submit) submit.disabled = true;
        try {
          await request("/contact", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          contact.reset();
          window.toast?.(
            "Sua mensagem foi recebida pela equipe PetLove.",
            "fa-paper-plane",
          );
        } catch (err) {
          window.toast?.(err.message, "fa-circle-xmark");
        } finally {
          if (submit) submit.disabled = false;
        }
      };

    const newsletter = document.querySelector("#news-form");
    if (newsletter)
      newsletter.onsubmit = async (e) => {
        e.preventDefault();
        const email = newsletter.querySelector(
          "input[type=email],input",
        )?.value;
        const submit = newsletter.querySelector(
          "button[type=submit],button:not([type])",
        );
        if (submit) submit.disabled = true;
        try {
          await request("/newsletter", {
            method: "POST",
            body: JSON.stringify({ email }),
          });
          newsletter.reset();
          window.toast?.(
            "Seu e-mail foi cadastrado na newsletter PetLove.",
            "fa-envelope",
          );
        } catch (err) {
          window.toast?.(err.message, "fa-circle-xmark");
        } finally {
          if (submit) submit.disabled = false;
        }
      };

    // Agendamento: horário é validado no servidor para evitar dupla reserva.
    const booking = document.querySelector("#book-form");
    if (booking)
      booking.onsubmit = async (e) => {
        e.preventDefault();
        if (!booking.dataset.slot) {
          window.toast?.("Escolha um horário.", "fa-clock");
          return;
        }
        const d = formData(booking);
        // A API recebe a data normalizada em ISO, embora o usuário digite DD/MM/AAAA.
        const dateParts = String(d.date || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (!dateParts) {
          window.toast?.("Informe a data no formato DD/MM/AAAA.", "fa-calendar-xmark");
          return;
        }
        const parsedDate = new Date(Number(dateParts[3]), Number(dateParts[2]) - 1, Number(dateParts[1]));
        if (parsedDate.getFullYear() !== Number(dateParts[3]) || parsedDate.getMonth() !== Number(dateParts[2]) - 1 || parsedDate.getDate() !== Number(dateParts[1])) {
          window.toast?.("Informe uma data válida.", "fa-calendar-xmark");
          return;
        }
        d.date = `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}`;
        d.slot = booking.dataset.slot;
        try {
          await request("/bookings", {
            method: "POST",
            body: JSON.stringify(d),
          });
          const result = document.querySelector("#book-result");
          if (result)
            result.innerHTML =
              '<div class="card"><b>Solicitação registrada!</b><p>A equipe PetLove confirmará o horário por contato.</p></div>';
          booking.reset();
          delete booking.dataset.slot;
          document.querySelector("#slots").innerHTML = "";
          window.toast?.(
            "Solicitação de agendamento enviada! A equipe PetLove confirmará o horário.",
            "fa-calendar-check",
          );
        } catch (err) {
          window.toast?.(err.message, "fa-circle-xmark");
        }
      };

    // Cupom validado na API; só então o cálculo visual local é atualizado.
    document.querySelectorAll("#coupon-form").forEach(
      (form) =>
        (form.onsubmit = async (e) => {
          e.preventDefault();
          const input = form.querySelector("input");
          const code = input.value.trim().toUpperCase();
          try {
            await request("/coupons/validate", {
              method: "POST",
              body: JSON.stringify({ code }),
            });
            localStorage.setItem("pl_coupon", JSON.stringify(code));
            input.value = "";
            window.toast?.("Cupom validado e aplicado.", "fa-ticket");
            location.reload();
          } catch (err) {
            const msg = document.querySelector("#coupon-msg");
            if (msg) msg.textContent = err.message;
          }
        }),
    );

    // Cotação de frete por CEP; preço e modalidade enviados ao backend.
    const cepBtn = document.querySelector("#cep-btn");
    if (cepBtn)
      cepBtn.onclick = async (e) => {
        e.preventDefault();
        const cep = document.querySelector("#cep")?.value || "";
        const subtotal = window.PetLoveCart?.subtotal?.() || 0;
        const out = document.querySelector("#cep-r");
        try {
          const data = await request("/shipping/quote", {
            method: "POST",
            body: JSON.stringify({ cep, subtotal }),
          });
          const standard = data.options.find((o) => o.id === "standard");
          if (standard) {
            localStorage.setItem("pl_ship", JSON.stringify(standard.price));
            document.dispatchEvent(new Event("cart:changed"));
          }
          out.innerHTML =
            data.options
              .map(
                (o) =>
                  `<div><b>${escapeHtml(o.name)}</b> · ${escapeHtml(o.days)} · ${o.price === 0 ? "Grátis" : Number(o.price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</div>`,
              )
              .join("") + `<small>${escapeHtml(data.notice)}</small>`;
        } catch (err) {
          out.textContent = err.message;
        }
      };

    // Seleção do meio de pagamento: o cartão inteiro responde ao clique e ao teclado.
    const payOptions = [...document.querySelectorAll(".pay-opt")];
    const setPaymentMethod = (method) => {
      payOptions.forEach((option) => {
        const selected = option.dataset.pay === method;
        option.classList.toggle("active", selected);
        option.setAttribute("aria-pressed", String(selected));
      });
      document.querySelectorAll("[data-paypane]").forEach((pane) => {
        pane.style.display = pane.dataset.paypane === method ? "flex" : "none";
      });
      try {
        localStorage.setItem("pl_pay", method);
      } catch {}
    };
    payOptions.forEach((option) => {
      option.addEventListener("click", () =>
        setPaymentMethod(option.dataset.pay),
      );
      option.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setPaymentMethod(option.dataset.pay);
        }
      });
    });
    let initialPayment = "pix";
    try {
      const saved = localStorage.getItem("pl_pay");
      if (["pix", "card", "boleto"].includes(saved)) initialPayment = saved;
    } catch {}
    setPaymentMethod(initialPayment);

    // Checkout: checkout hospedado do Mercado Pago. Dados de cartão nunca passam pela loja.
    const finish = document.querySelector("#finish");
    if (finish) {
      const cardBox = document.querySelector("#cc-box");
      if (cardBox) {
        cardBox.innerHTML =
          "<p>O pagamento com cartão é realizado em ambiente seguro do Mercado Pago após confirmar o pedido. Os dados do cartão não são armazenados pela PetLove.</p>";
      }
      finish.onclick = async () => {
        const form = document.querySelector("#co-form");
        const panes = document.querySelectorAll(".pane");
        const required = [
          ...panes[0].querySelectorAll("[required]"),
          ...panes[1].querySelectorAll("[required]"),
        ];
        for (const el of required) {
          if (!el.value.trim() || !el.checkValidity()) {
            el.reportValidity();
            el.focus();
            return;
          }
        }
        const data = formData(form);
        const pay =
          document.querySelector(".pay-opt.active")?.dataset.pay || "pix";
        const ship = document.querySelector("input[name=ship]:checked");
        const shipping =
          ship && Number(ship.value) > 25 ? "express" : "standard";
        let coupon = null;
        try {
          coupon = JSON.parse(localStorage.getItem("pl_coupon") || "null");
        } catch {}
        const payload = {
          customer: {
            name: data.name,
            email: data.email,
            phone: data.phone,
            cpf: data.cpf,
            pet: data.pet,
          },
          address: {
            cep: data.cep,
            street: data.street,
            number: data.number,
            district: data.district,
            city: data.city,
            comp: data.comp,
          },
          items: (window.PetLoveCart?.items?.() || []).map((item) => ({
            id: Number(item.id),
            q: Number(item.q),
          })),
          coupon,
          shipping,
          paymentMethod: pay,
        };
        finish.disabled = true;
        finish.innerHTML =
          '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Conectando ao Mercado Pago…';
        try {
          const result = await request("/orders", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          if (!result.checkoutUrl || !result.paymentConfigured) {
            throw new Error(
              "O pagamento ainda não está configurado. Entre em contato com a PetLove; nenhum pagamento foi realizado.",
            );
          }
          localStorage.setItem(
            "pl_last_order",
            JSON.stringify({
              code: result.order.code,
              total: result.order.total,
              date: Date.now(),
              name: data.name,
            }),
          );
          window.PetLoveCart?.clear?.();
          location.assign(result.checkoutUrl);
          return;
        } catch (err) {
          window.toast?.(err.message, "fa-circle-xmark");
          finish.disabled = false;
          finish.innerHTML =
            '<i class="fa-brands fa-mercado-pago" aria-hidden="true"></i> Pagar com Mercado Pago';
        }
      };
    }

    let deliveryMapTimer = null;
    let leafletPromise = null;
    function loadLeaflet() {
      if (window.L) return Promise.resolve();
      if (leafletPromise) return leafletPromise;
      leafletPromise = new Promise((resolve, reject) => {
        if (!document.querySelector('link[data-leaflet]')) {
          const css = document.createElement('link');
          css.rel = 'stylesheet';
          css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
          css.dataset.leaflet = '1';
          document.head.append(css);
        }
        let script = document.querySelector('script[data-leaflet]');
        if (script) {
          script.addEventListener('load', resolve, { once: true });
          script.addEventListener('error', () => reject(new Error('Não foi possível carregar o mapa. Verifique sua conexão e tente novamente.')), { once: true });
          if (window.L) resolve();
          return;
        }
        script = document.createElement('script');
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        script.dataset.leaflet = '1';
        script.onload = resolve;
        script.onerror = () => reject(new Error('Não foi possível carregar o mapa. Verifique sua conexão e tente novamente.'));
        document.head.append(script);
      });
      return leafletPromise;
    }

    async function startDeliveryMap(code) {
      const node = document.querySelector('#delivery-map');
      if (!node) return;
      try { await loadLeaflet(); } catch (error) {
        const note = document.querySelector('#map-note');
        if (note) note.textContent = error.message;
        return;
      }
      if (!window.L || node.dataset.initialized === '1') return;
      node.dataset.initialized = '1';
      if (deliveryMapTimer) clearInterval(deliveryMapTimer);
      const map = L.map(node, { scrollWheelZoom: false }).setView([-23.55, -46.63], 5);
      const layers = {
        street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }),
        satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles &copy; Esri' }),
      };
      layers.street.addTo(map);
      let marker = null, route = null, destination = null, geocoded = false, hybridLabels = null, hasFitted = false;
      const note = document.querySelector('#map-note'), updated = document.querySelector('#map-updated');
      const modeButtons = [...document.querySelectorAll('[data-map]')];
      function setMode(mode) {
        modeButtons.forEach((button) => button.classList.toggle('active', button.dataset.map === mode));
        Object.values(layers).forEach((layer) => map.removeLayer(layer));
        if (hybridLabels) { map.removeLayer(hybridLabels); hybridLabels = null; }
        layers[mode === 'street' ? 'street' : 'satellite'].addTo(map);
        if (mode === 'hybrid') hybridLabels = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Labels &copy; Esri' }).addTo(map);
      }
      modeButtons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.map)));
      async function getDestination(address) {
        if (geocoded || !address) return;
        geocoded = true;
        const query = [address.street, address.number, address.district, address.city, address.cep, 'Brasil'].filter(Boolean).join(', ');
        try {
          const response = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(query));
          const places = await response.json();
          if (places?.[0]) {
            const ll = [Number(places[0].lat), Number(places[0].lon)];
            destination = L.marker(ll).addTo(map).bindPopup('Endereço de entrega');
            if (!marker) map.setView(ll, 14);
          }
        } catch { /* O mapa continua disponível mesmo se a geocodificação falhar. */ }
      }
      async function refresh() {
        try {
          const data = await request(`/orders/tracking?code=${encodeURIComponent(code)}`);
          await getDestination(data.address);
          if (data.location) {
            const ll = [data.location.latitude, data.location.longitude];
            if (!marker) marker = L.marker(ll).addTo(map).bindPopup('Entregador');
            else marker.setLatLng(ll);
            updated.textContent = 'GPS atualizado ' + new Date(data.location.updatedAt).toLocaleTimeString('pt-BR') + ' · precisão ±' + Math.round(data.location.accuracy) + ' m';
            note.textContent = 'Posição enviada pelo aparelho do entregador.';
            if (!route && destination) {
              try {
                const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${ll[1]},${ll[0]};${destination.getLatLng().lng},${destination.getLatLng().lat}?overview=full&geometries=geojson`);
                const routeData = await response.json();
                if (routeData.routes?.[0]) route = L.geoJSON(routeData.routes[0].geometry, { style: { weight: 5, opacity: .8 } }).addTo(map);
              } catch { /* A rota é complementar; o marcador GPS continua funcionando. */ }
            }
            if (destination && !hasFitted) { map.fitBounds(L.latLngBounds([ll, destination.getLatLng()]), { padding: [30, 30] }); hasFitted = true; }
            else if (!destination && !hasFitted) { map.setView(ll, 15); hasFitted = true; }
          } else {
            updated.textContent = 'Aguardando GPS do entregador';
            note.textContent = 'O mapa está pronto. O marcador aparecerá quando o entregador iniciar o compartilhamento GPS.';
          }
        } catch (error) {
          updated.textContent = 'Não foi possível atualizar a localização';
          note.textContent = error.message || 'Confira o código do pedido e tente novamente.';
        }
      }
      setTimeout(() => map.invalidateSize(), 100);
      await refresh();
      deliveryMapTimer = setInterval(refresh, 10000);
    }

    // Rastreamento consulta pedidos reais persistidos no servidor.
    const trackForm = document.querySelector("#track-form");
    if (trackForm) {
      const codeFromUrl = new URLSearchParams(location.search).get("code");
      if (codeFromUrl) {
        const codeInput = document.querySelector("#code");
        if (codeInput) { codeInput.value = codeFromUrl.toUpperCase(); }
      }
      trackForm.onsubmit = async (e) => {
        e.preventDefault();
        const code = document.querySelector("#code").value.trim().toUpperCase();
        const target = document.querySelector("#track");
        target.textContent = "Consultando pedido…";
        try {
          const data = await request(
            `/orders/tracking?code=${encodeURIComponent(code)}`,
          );
          const fulfillmentLabels = {
            received: "Pedido recebido",
            processing: "Separado",
            shipped: "Em rota",
            delivered: "Entregue",
            cancelled: "Cancelado",
          };
          const fulfillmentOrder = ["received", "processing", "shipped", "delivered"];
          const currentStatus = String(data.fulfillmentStatus || "received").toLowerCase();
          const currentIndex = fulfillmentOrder.indexOf(currentStatus);
          const progress = currentStatus === "cancelled" ? -1 : Math.max(0, currentIndex);
          const progressHtml = currentStatus === "cancelled"
            ? `<div class="track-cancelled">Este pedido foi cancelado.</div>`
            : `<div class="track-line">${fulfillmentOrder.map((status, index) => `<div class="track-step ${index <= progress ? "done" : ""} ${status === currentStatus ? "current" : ""}"><i class="fa-solid ${index <= progress ? "fa-circle-check" : status === "shipped" ? "fa-truck-fast" : status === "delivered" ? "fa-house-circle-check" : status === "processing" ? "fa-box" : "fa-receipt"}"></i>${fulfillmentLabels[status]}</div>`).join("")}</div>`;
          const historyHtml = (data.events || []).map((ev) => {
            const status = String(ev.status || "").toLowerCase();
            const label = fulfillmentLabels[status] || ev.description || "Atualização do pedido";
            return `<div class="track-history-item"><span class="mono">${new Date(ev.date).toLocaleString("pt-BR")}</span> — ${escapeHtml(label)}</div>`;
          }).join("");
          target.innerHTML = `<div class="card"><div class="track-order-head"><div><small class="mono">PEDIDO</small><h3>${escapeHtml(data.code)}</h3></div><div><small class="mono">STATUS ATUAL</small><h3>${escapeHtml(fulfillmentLabels[currentStatus] || currentStatus)}</h3></div></div><p>Status do pagamento: <b>${escapeHtml(data.paymentStatus)}</b></p>${progressHtml}<div class="track-history"><h4>Histórico do pedido</h4>${historyHtml || "<p>As atualizações aparecerão aqui.</p>"}</div><section class="live-map-card"><div class="live-map-head"><div><b>Localização da entrega</b><small id="map-updated">Preparando mapa…</small></div><div class="map-modes"><button type="button" data-map="street" class="active">Ruas</button><button type="button" data-map="satellite">Satélite</button><button type="button" data-map="hybrid">Híbrido</button></div></div><div id="delivery-map" role="img" aria-label="Mapa de localização do entregador"></div><p class="map-note" id="map-note">O mapa está carregando. O marcador aparecerá quando o entregador iniciar o compartilhamento GPS.</p></section></div>`;
          startDeliveryMap(code);
        } catch (err) {
          target.textContent = err.message;
        }
      };
      if (codeFromUrl) trackForm.requestSubmit();
    }
  });
})();
