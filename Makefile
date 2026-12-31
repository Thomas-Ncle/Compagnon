# Compagnon. « make » ou « make aide » liste les commandes.
SHELL := /bin/bash
.SHELLFLAGS := -euo pipefail -c
.DEFAULT_GOAL := aide

# Node.js et Rust installés dans le dossier personnel
export PATH := $(HOME)/.local/share/nodejs/bin:$(HOME)/.cargo/bin:$(PATH)

APP    := app
BANC   := $(APP)/tools/banc-gnome
BIN    := $(APP)/src-tauri/target/release/compagnon
ICONE  := $(APP)/src-tauri/icons/icon.png
ESSAIS := full menu glisser accroche betises chambre tour info discret sommeil reglages extension musique liens barre compagnons fusee duel ecrans
CIBLE_WINDOWS := x86_64-pc-windows-gnu
CIBLES_MACOS := aarch64-apple-darwin x86_64-apple-darwin
PAQUETS := pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev

.PHONY: aide verifier test web compiler paquets windows windows-installateur macos originaux lancer installer desinstaller cle essais essai-% nettoyer

aide: ## Affiche cette aide
	@grep -hE '^[a-z%-]+:.*## ' $(MAKEFILE_LIST) | sed -E 's/^([a-z%-]+):.*## (.*)/  make \1|\2/' | column -t -s '|'

verifier: ## Vérifie que les outils de compilation sont présents
	@for o in node npm cargo pkg-config; do command -v $$o >/dev/null || { echo "Il manque $$o (voir app/README.md)"; exit 1; }; done
	@pkg-config --exists webkit2gtk-4.1 gtk+-3.0 || { echo "Il manque des bibliothèques : sudo apt install $(PAQUETS)"; exit 1; }

$(APP)/node_modules: $(APP)/package-lock.json
	cd $(APP) && npm ci
	@touch $@

# Celle de Boulon, sauf si une autre est déjà en place
$(ICONE):
	mkdir -p $(@D) && cp $(APP)/icone.png $@

test: $(APP)/node_modules ## Lance les tests et le contrôle des types
	cd $(APP) && npm test && npm run check

web: $(APP)/node_modules
	cd $(APP) && npm run build

compiler: verifier test web $(ICONE) ## Teste puis compile la version optimisée
	cd $(APP)/src-tauri && cargo build --release --features custom-protocol

VERSION = $(shell sed -n 's/^version = "\(.*\)"/\1/p' $(APP)/src-tauri/Cargo.toml | head -1)
SORTIE := publication

# Seuls les personnages originaux sont publiés
originaux:
	@for f in anims sounds walls menu news.json; do [ ! -e $(APP)/web/$$f ] || { echo "Refus : $(APP)/web/$$f n'est pas à publier. Les paquets se créent sur GitHub (publier.yml)."; exit 1; }; done

paquets: originaux $(BIN) ## Crée les paquets .deb et .rpm, et l'extension GNOME seule
	python3 $(APP)/tools/paquet-linux.py $(BIN) $(VERSION) $(SORTIE)

windows-installateur: originaux windows ## Crée l'installateur Windows (demande nsis)
	mkdir -p $(SORTIE)
	makensis -V2 -DVERSION=$(VERSION) -DBUILD=$(CURDIR)/$(APP)/src-tauri/target/$(CIBLE_WINDOWS)/release -DICONE=$(CURDIR)/$(APP)/src-tauri/icons/icon.ico -DLICENCE=$(CURDIR)/LICENSE -DSORTIE=$(CURDIR)/$(SORTIE)/Compagnon-$(VERSION)-installateur.exe $(APP)/tools/installateur.nsi
	cp Compagnon-windows.zip $(SORTIE)/Compagnon-$(VERSION)-windows.zip

windows: $(APP)/node_modules $(ICONE) ## Crée Compagnon-windows.zip, à copier sur un PC Windows
	@for o in node npm rustup python3 x86_64-w64-mingw32-gcc; do command -v $$o >/dev/null || { echo "Il manque $$o. Pour mingw : sudo apt install gcc-mingw-w64-x86-64"; exit 1; }; done
	@python3 -c 'import PIL' 2>/dev/null || { echo "Il manque Pillow : sudo apt install python3-pil"; exit 1; }
	@$(MAKE) --no-print-directory test web
	rustup target add $(CIBLE_WINDOWS)
	python3 $(APP)/tools/icone.py
	cd $(APP)/src-tauri && cargo build --release --target $(CIBLE_WINDOWS) --features custom-protocol
	python3 $(APP)/tools/paquet-windows.py $(APP)/src-tauri/target/$(CIBLE_WINDOWS)/release Compagnon-windows.zip

macos: $(APP)/node_modules $(ICONE) ## Crée Compagnon-macos.zip, seulement sur un Mac (GitHub le fait à chaque envoi)
	@[ "$$(uname)" = Darwin ] || { echo "À lancer sur un Mac, ou par GitHub (.github/workflows/macos.yml)"; exit 1; }
	@$(MAKE) --no-print-directory test web
	rustup target add $(CIBLES_MACOS)
	cd $(APP)/src-tauri && MACOSX_DEPLOYMENT_TARGET=11.0 cargo build --release $(addprefix --target ,$(CIBLES_MACOS)) --features custom-protocol
	python3 $(APP)/tools/paquet-macos.py $(foreach c,$(CIBLES_MACOS),$(APP)/src-tauri/target/$(c)/release/compagnon) Compagnon-macos.zip $(DMG)

$(BIN):
	@$(MAKE) --no-print-directory compiler

lancer: $(BIN) ## Lance le compagnon sans l'installer, recompilé si le code a changé
	@[ -z "$$(find $(APP)/src $(APP)/web $(APP)/src-tauri/src -type f -newer $(BIN) -print -quit)" ] || $(MAKE) --no-print-directory compiler
	./$(BIN)

installer: $(BIN) ## Installe le compagnon dans tes applications (sans mot de passe)
	$(APP)/installer.sh

desinstaller: ## Enlève le compagnon, en gardant tes réglages
	$(APP)/installer.sh --enlever

essais: $(BIN) ## Rejoue tous les essais dans un GNOME isolé (plusieurs minutes)
	@$(MAKE) --no-print-directory -k $(addprefix essai-,$(ESSAIS))

essai-ecrans: export MODE := 1024x768
essai-%: $(BIN) ## Rejoue un seul essai, par exemple make essai-tour
	@echo "== $*"
	@cd $(BANC) && Q=$(CURDIR)/$(APP) N=$(or $(N),1) timeout 90 ./iso.sh ./sys.sh ./shell.sh $*.py 2>&1 | tee $*.log
	@! grep -qE '^RATE|vivant False' $(BANC)/$*.log

cle: ## Crée la clé qui signe les mises à jour (une seule fois, par le propriétaire du dépôt)
	$(APP)/tools/cle-maj.sh

nettoyer: ## Efface ce que la compilation et les essais ont créé
	rm -rf $(APP)/src-tauri/target $(APP)/web/{main,room,tower,settings-page}.js $(BANC)/iso $(BANC)/*.log $(BANC)/*.png $(BANC)/__pycache__
