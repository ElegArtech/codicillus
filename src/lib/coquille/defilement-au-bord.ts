/**
 * LE DÉFILEMENT D'UN GLISSEMENT PRÈS D'UN BORD. Il avance à chaque image, d'autant plus
 * vite que le pointeur est près du bord. Le navigateur n'émet `dragover` que quelques fois
 * par seconde : défiler à chaque événement avançait par à-coups.
 */
const BORD = 72;
const VITESSE_MAX = 900;
/** Sans nouvelle du pointeur, le glissement est fini ou sorti de la fenêtre. */
const SILENCE_MAX = 600;

export function defilementAuBord(): {
	suivre: (element: HTMLElement, y: number) => void;
	arreter: () => void;
} {
	let image: number | null = null;
	let cible: HTMLElement | null = null;
	let pointeur = 0;
	let vu = 0;
	let precedente = 0;
	/* `scrollTop` arrondit : la position exacte est tenue ici. */
	let position = 0;

	function vitesse(): number {
		if (cible === null) return 0;
		const { top, bottom } = cible.getBoundingClientRect();
		const haut = top + BORD - pointeur;
		const bas = pointeur - (bottom - BORD);
		if (haut > 0) return -VITESSE_MAX * Math.min(1, haut / BORD);
		if (bas > 0) return VITESSE_MAX * Math.min(1, bas / BORD);
		return 0;
	}
	function arreter(): void {
		if (image !== null) cancelAnimationFrame(image);
		image = null;
		cible = null;
	}
	function avancer(instant: number): void {
		const v = vitesse();
		if (cible === null || v === 0 || performance.now() - vu > SILENCE_MAX) {
			arreter();
			return;
		}
		position += (v * Math.min(50, Math.max(0, instant - precedente))) / 1000;
		position = Math.max(0, Math.min(position, cible.scrollHeight - cible.clientHeight));
		precedente = instant;
		cible.scrollTop = position;
		image = requestAnimationFrame(avancer);
	}
	return {
		suivre(element, y) {
			cible = element;
			pointeur = y;
			vu = performance.now();
			if (image !== null || vitesse() === 0) return;
			precedente = vu;
			position = element.scrollTop;
			image = requestAnimationFrame(avancer);
		},
		arreter
	};
}
