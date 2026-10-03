      <div className="grid grid-cols-2 gap-4">
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Rotation
          <input
            type="range"
            min="-45"
            max="45"
            step="1"
            value={layer.rotation || 0}
            onChange={(event) => onChange({ rotation: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Tile Spacing
          <input
            type="range"
            min="48"
            max="180"
            step="2"
            value={layer.spacing || 110}
            onChange={(event) => onChange({ spacing: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
      </div>
