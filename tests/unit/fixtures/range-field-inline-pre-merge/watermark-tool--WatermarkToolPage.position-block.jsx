                      <div className="grid grid-cols-2 gap-4">
                        <label
                          className="block text-sm font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Position X
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={selectedLayer.x || 0.5}
                            onChange={(event) =>
                              updateLayer(selectedLayer.id, {
                                x: Number(event.target.value),
                              })
                            }
                            className="w-full mt-2"
                          />
                        </label>
                        <label
                          className="block text-sm font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Position Y
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={selectedLayer.y || 0.5}
                            onChange={(event) =>
                              updateLayer(selectedLayer.id, {
                                y: Number(event.target.value),
                              })
                            }
                            className="w-full mt-2"
                          />
                        </label>
                      </div>
