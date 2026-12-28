let listeners = [];

export function notify(message, type = "success") {
  listeners.forEach((listener) => listener({ message, type, id: Date.now() }));
}

export function subscribeToast(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((item) => item !== listener);
  };
}
