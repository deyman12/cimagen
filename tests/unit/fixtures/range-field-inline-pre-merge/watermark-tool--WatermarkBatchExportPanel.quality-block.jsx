      <div>
        <label
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Quality
        </label>
        <input
          type="range"
          min="0.5"
          max="1"
          step="0.01"
          value={quality}
          onChange={(event) => onQualityChange(Number(event.target.value))}
          className="w-full"
        />
      </div>
