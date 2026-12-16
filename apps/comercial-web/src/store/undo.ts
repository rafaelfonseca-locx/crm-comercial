/**
 * Ação de desfazer da última mensagem. Funções não vão para o Redux, então a mensagem
 * guarda só "tem desfazer" e a função fica aqui até a próxima mensagem.
 */
let pending: (() => unknown) | null = null;

export const setUndo = (fn: (() => unknown) | null) => {
	pending = fn;
};

export const runUndo = () => {
	const fn = pending;
	pending = null;
	return fn?.();
};
