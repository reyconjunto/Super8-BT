(function (root) {
    const VARIANT = 'double-super8';

    function generate(players, matrix, shuffle) {
        if (players.length !== 16 || players.filter(player => player.isSeed).length !== 8) {
            throw new Error('Cadastre 16 atletas e marque exatamente 8 cabeças de chave.');
        }
        const seeds = shuffle(players.filter(player => player.isSeed));
        const others = shuffle(players.filter(player => !player.isSeed));
        const groups = ['A', 'B'].map((letter, index) => ({
            id: 'super8_' + letter,
            name: 'Grupo ' + letter,
            participants: shuffle(seeds.slice(index * 4, index * 4 + 4).concat(others.slice(index * 4, index * 4 + 4)))
        }));
        const rounds = matrix.map((games, roundIndex) => ({
            roundNum: roundIndex + 1,
            matches: games.flatMap((indices, matchIndex) => groups.map(group => ({
                id: group.id + '_r' + roundIndex + '_m' + matchIndex,
                groupId: group.id,
                groupName: group.name,
                t1: indices.slice(0, 2).map(index => group.participants[index]),
                t2: indices.slice(2).map(index => group.participants[index]),
                dummies: [],
                score1: null,
                score2: null,
                finished: false
            })))
        }));
        return { type: 'individual', variant: VARIANT, participants: players, groups, rounds };
    }

    function groupStats(tournament) {
        const stats = Object.fromEntries(tournament.groups.flatMap(group => group.participants).map(player => [player.id, {
            obj: player, wins: 0, sg: 0, pro: 0, matches: 0
        }]));
        tournament.rounds.filter(round => !round.isCrossFinal).forEach(round => round.matches.forEach(match => {
            if (!match.finished || match.score1 == null || match.score2 == null) return;
            const scores = [Number(match.score1), Number(match.score2)];
            [match.t1, match.t2].forEach((pair, side) => pair.forEach(player => {
                const record = stats[player.id];
                record.matches++;
                record.wins += scores[side] > scores[1 - side] ? 1 : 0;
                record.pro += scores[side];
                record.sg += scores[side] - scores[1 - side];
            }));
        }));
        return stats;
    }

    function makeFinal(tournament, rankings) {
        if (tournament.rounds.some(round => round.isCrossFinal)) throw new Error('A final já foi gerada.');
        if (!tournament.rounds.every(round => round.matches.every(match => match.finished))) {
            throw new Error('Conclua os 28 jogos dos grupos antes de gerar a final.');
        }
        const [groupA, groupB] = rankings;
        return {
            roundNum: tournament.rounds.length + 1,
            isCrossFinal: true,
            isKnockout: true,
            knockoutLabel: 'Final',
            matches: [{
                id: 'super8_final', groupName: 'Final',
                t1: [groupA[0].obj, groupB[1].obj],
                t2: [groupB[0].obj, groupA[1].obj],
                dummies: [], score1: null, score2: null, finished: false
            }]
        };
    }

    const api = { generate, groupStats, makeFinal };
    if (typeof module !== 'undefined') module.exports = api;
    root.DoubleSuper8 = api;
    if (typeof App === 'undefined') return;

    const byId = id => document.getElementById(id);
    const active = () => App.state.tournament?.variant === VARIANT;
    const selected = () => App.state.individualVariant === VARIANT;
    const escape = value => App.escapeHtml(String(value));
    const rankings = () => {
        const stats = groupStats(App.state.tournament);
        return App.state.tournament.groups.map(group => Scoring.sortRanking(group.participants.map(player => stats[player.id])));
    };

    const selectFormat = App.selectFormat;
    App.selectFormat = format => {
        App.state.individualVariant = null;
        byId('num-players-input').disabled = false;
        selectFormat(format);
        byId('super8-seed-status').hidden = true;
    };
    const card = document.createElement('div');
    card.className = 'format-card';
    card.id = 'format-double-super8';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.innerHTML = '<h3>🎾 2 Super 8 + final</h3><p>16 atletas · 2 grupos de 8 · 4 cabeças de chave por grupo. Sete jogos por atleta e final cruzada.</p>';
    document.querySelector('.format-options').append(card);
    card.onclick = () => {
        App.selectFormat('individual');
        App.state.individualVariant = VARIANT;
        document.querySelectorAll('.format-card').forEach(item => item.classList.remove('selected'));
        card.classList.add('selected');
        byId('num-players-input').value = 16;
        byId('num-players-input').disabled = true;
        byId('individual-setup').style.display = 'none';
        byId('max-matches-input').value = '';
        byId('ux-tb').value = '5';
        byId('num-players-hint').textContent = 'Marque 8 atletas com a estrela. O sorteio distribui 4 cabeças de chave e 4 demais atletas em cada grupo. Final: 1º A + 2º B × 1º B + 2º A.';
        App.validateFormatSetup();
    };
    card.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); }
    };

    const seedStatus = document.createElement('p');
    seedStatus.id = 'super8-seed-status';
    seedStatus.hidden = true;
    seedStatus.setAttribute('role', 'status');
    byId('players-list').before(seedStatus);
    function updateSeedStatus() {
        seedStatus.hidden = !selected();
        if (!selected()) return;
        const count = byId('players-list').querySelectorAll('.seed-toggle.is-seed').length;
        seedStatus.textContent = count + ' de 8 cabeças de chave marcados · 4 serão sorteados para cada grupo.';
        byId('btn-next-to-pairs').disabled ||= count !== 8;
    }
    const validatePlayers = App.validatePlayers;
    App.validatePlayers = () => { validatePlayers(); updateSeedStatus(); };
    const toggleSeed = App.toggleSeed;
    App.toggleSeed = event => {
        toggleSeed(event);
        if (selected()) App.validatePlayers();
    };
    const playersScreen = App.goToPlayersScreen;
    App.goToPlayersScreen = () => {
        playersScreen();
        if (selected()) {
            byId('players-title').textContent = 'Participantes · 2 Super 8';
            document.querySelector('#setup-players-screen p').textContent = 'Cadastre os 16 atletas e marque os 8 cabeças de chave com a estrela.';
            byId('btn-next-to-pairs').textContent = 'Sortear grupos e iniciar';
            updateSeedStatus();
        }
    };
    const start = App.startTournament;
    App.startTournament = () => {
        if (selected() && (App.state.players.length !== 16 || App.state.players.filter(player => player.isSeed).length !== 8)) {
            byId('setup-error').textContent = 'Marque exatamente 8 cabeças de chave para distribuir 4 por grupo.';
            return;
        }
        if (selected() && new Set(App.state.players.map(player => player.name.trim().toLocaleLowerCase('pt-BR'))).size !== 16) {
            byId('setup-error').textContent = 'Use nomes diferentes para identificar os 16 atletas.';
            return;
        }
        start();
    };
    const generateRounds = IndividualMode.generateRounds;
    IndividualMode.generateRounds = (players, courts, limit) => selected()
        ? generate(players, IndividualMode.MATRIX_8, items => Utils.shuffle([...items]))
        : generateRounds(players, courts, limit);

    const recalculate = App.recalculateAllStats;
    App.recalculateAllStats = () => {
        if (active()) App.state.stats = groupStats(App.state.tournament);
        else recalculate();
    };

    const panel = document.createElement('div');
    panel.id = 'super8-panel';
    panel.className = 'glass-card';
    panel.hidden = true;
    byId('tournament-kpis').before(panel);
    function renderPanel() {
        panel.hidden = !active();
        if (!active()) return;
        const tournament = App.state.tournament;
        const final = tournament.rounds.find(round => round.isCrossFinal);
        const completed = tournament.rounds.filter(round => !round.isCrossFinal).flatMap(round => round.matches).filter(match => match.finished).length;
        panel.replaceChildren();
        const heading = document.createElement('h3');
        heading.textContent = '2 Super 8 + final';
        const status = document.createElement('p');
        status.textContent = completed + ' de 28 jogos dos grupos concluídos · Final: 1º A + 2º B × 1º B + 2º A.';
        panel.append(heading, status);
        if (App.isViewMode) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-primary';
        button.textContent = final ? 'Reabrir grupos e refazer final' : 'Gerar final cruzada';
        button.disabled = !final && completed !== 28;
        button.onclick = async () => {
            if (final) {
                if (!confirm('Reabrir os grupos e remover a final atual? O resultado da final também será apagado.')) return;
                tournament.rounds = tournament.rounds.filter(round => !round.isCrossFinal);
            } else {
                try { tournament.rounds.push(makeFinal(tournament, rankings())); }
                catch (error) { alert(error.message); return; }
            }
            App.recalculateAllStats();
            App.renderKPIs(); App.renderRounds(); App.renderRanking(); App.renderCourtsDashboard();
            await App.saveState();
        };
        panel.append(button);
    }
    const renderRounds = App.renderRounds;
    App.renderRounds = () => { renderRounds(); renderPanel(); };

    const renderRanking = App.renderRanking;
    App.renderRanking = () => {
        if (!active()) { renderRanking(); return; }
        const tournament = App.state.tournament;
        const tables = rankings();
        const container = byId('ranking-container');
        container.innerHTML = '';
        const final = tournament.rounds.find(round => round.isCrossFinal)?.matches[0];
        if (final?.finished) {
            const winners = final.score1 > final.score2 ? final.t1 : final.t2;
            container.innerHTML = '<div class="glass-card"><h3>🏆 Dupla campeã</h3><p>' + winners.map(player => escape(player.name)).join(' e ') + '</p></div>';
        }
        tournament.groups.forEach((group, groupIndex) => {
            const rows = tables[groupIndex].map((record, index) => {
                const total = record.pro * 2 - record.sg;
                const efficiency = total ? Math.round(100 * record.pro / total) : 0;
                return '<tr><td>' + (index + 1) + '</td><td class="player-name">' + escape(record.obj.name) + (record.obj.isSeed ? ' ⭐' : '') + '</td><td>' + record.matches + '</td><td>' + record.wins + '</td><td>' + record.sg + '</td><td>' + record.pro + '</td><td>' + efficiency + '%</td></tr>';
            }).join('');
            container.innerHTML += '<h3>' + escape(group.name) + ' · 4 cabeças de chave</h3><div class="table-responsive glass-card"><table class="ranking-table"><thead><tr><th>#</th><th>Atleta</th><th>J</th><th>V</th><th>SG</th><th>Pró</th><th>Eficiência</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        });
        const note = document.createElement('p');
        note.textContent = 'Classificação dos grupos: vitórias, saldo de games, eficiência, menos jogos e cabeça de chave. Em empate total, vale a ordem do sorteio do grupo. A final define a dupla campeã.';
        container.append(note);
    };

    const openScore = App.openScoreModal;
    App.openScoreModal = (id, roundNumber) => {
        if (active()) {
            const final = App.state.tournament.rounds.find(round => round.isCrossFinal);
            if (final && !final.matches.some(match => match.id === id)) {
                alert('Use “Reabrir grupos e refazer final” antes de corrigir um resultado dos grupos.');
                return;
            }
        }
        openScore(id, roundNumber);
    };
    const assignCourt = App.assignCourt;
    App.assignCourt = (id, court) => {
        if (active() && court > 0) {
            const matches = App.state.tournament.rounds.flatMap(round => round.matches);
            const match = matches.find(item => item.id === id);
            const players = new Set(match ? match.t1.concat(match.t2).map(player => player.id) : []);
            if (matches.some(item => item.id !== id && !item.finished && item.court > 0 && item.t1.concat(item.t2).some(player => players.has(player.id)))) {
                alert('Um atleta desta partida já está em quadra. Chame outra partida disponível.');
                return;
            }
        }
        assignCourt(id, court);
    };
})(typeof window === 'undefined' ? globalThis : window);
