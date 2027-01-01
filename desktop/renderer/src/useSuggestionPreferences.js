import { useCallback, useEffect, useRef, useState } from "react";
import {
  normalizeAvailableTime,
  normalizeEnergyLevel,
  readSuggestionPreferences
} from "../../../packages/core/src/tasks/suggestionPreferences.js";

const SAVE_DELAY = 250;

function sameValues(a, b) {
  return a.energyLevel === b.energyLevel && a.availableTime === b.availableTime;
}

export function useSuggestionPreferences(user, savePreferences) {
  const initialRef = useRef(null);
  if (initialRef.current === null) initialRef.current = readSuggestionPreferences(user);

  const [energyLevel, setEnergyLevel] = useState(initialRef.current.energyLevel);
  const [availableTime, setAvailableTime] = useState(initialRef.current.availableTime);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const latest = useRef(initialRef.current);
  const saved = useRef(initialRef.current);
  const timer = useRef(null);
  const mountedRef = useRef(true);
  const queue = useRef({ running: false, queued: false });
  const saveRef = useRef(savePreferences);
  saveRef.current = savePreferences;

  const flush = useCallback(async () => {
    if (queue.current.running) {
      queue.current.queued = true;
      return;
    }
    queue.current.running = true;
    if (mountedRef.current) setSaving(true);
    try {
      while (true) {
        const desired = { ...latest.current };
        if (sameValues(desired, saved.current)) break;
        await saveRef.current(desired);
        saved.current = desired;
        if (!sameValues(latest.current, desired)) continue;
        if (mountedRef.current) setError("");
        break;
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err?.message || "Could not save your preferences.");
      }
    } finally {
      queue.current.running = false;
      if (mountedRef.current) setSaving(false);
      if (queue.current.queued) {
        queue.current.queued = false;
        void flush();
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const flushNow = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        void flush();
      }
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", flushNow);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", flushNow);
    };
  }, [flush]);

  const commit = useCallback((next) => {
    const normalized = {
      energyLevel: normalizeEnergyLevel(next.energyLevel) || latest.current.energyLevel,
      availableTime: normalizeAvailableTime(next.availableTime)
    };
    latest.current = normalized;
    setEnergyLevel(normalized.energyLevel);
    setAvailableTime(normalized.availableTime);
    setError("");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void flush();
    }, SAVE_DELAY);
  }, [flush]);

  const setEnergy = useCallback((value) => {
    if (!normalizeEnergyLevel(value)) return;
    commit({ energyLevel: value, availableTime: latest.current.availableTime });
  }, [commit]);

  const setMinutes = useCallback((value) => {
    commit({ energyLevel: latest.current.energyLevel, availableTime: value });
  }, [commit]);

  const retry = useCallback(() => {
    setError("");
    void flush();
  }, [flush]);

  return {
    energy: energyLevel,
    minutes: availableTime,
    setEnergy,
    setMinutes,
    saving,
    error,
    retry
  };
}