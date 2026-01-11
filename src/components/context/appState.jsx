import React from 'react'
import AppContext from './appContext'
import { useMemo } from 'react'

const AppState = (props) => {
    const API_BASE = process.env.REACT_APP_API_BASE || 'http://localhost:8000'

    const getJson = async (path, options = {}) => {
        const res = await fetch(`${API_BASE}${path}`, options)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return await res.json()
    }

    const api = useMemo(() => ({
        // Catalog
        getBlueprints: () => getJson('/api/printify/blueprints'),
        getBlueprint: (id) => getJson(`/api/printify/blueprints/${encodeURIComponent(id)}`),

        // Cloudinary upload
        uploadToCloudinary: async (file) => {
            const url = 'https://api.cloudinary.com/v1_1/dextrzp2q/image/upload'
            const formData = new FormData()
            formData.append('file', file)
            formData.append('upload_preset', 'dga8po59')
            const response = await fetch(url, { method: 'post', body: formData })
            if (!response.ok) throw new Error(`Cloudinary HTTP ${response.status}`)
            return await response.json()
        },

        // Create product using backend
        createProduct: async (payload) => {
            const url = `${API_BASE}/api/printify/create-product`
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            if (!res.ok) {
                const text = await res.text().catch(() => '')
                throw new Error(`Create product HTTP ${res.status}: ${text}`)
            }
            return await res.json()
        },

        // Providers (public catalog service proxy)
        getPrintProviders: (blueprintId) => getJson(`/api/printify/printproviders/${encodeURIComponent(blueprintId)}`),

        // Variants (v1 proxy)
        getProviderVariants: (blueprintId, providerId) =>
            getJson(`/api/printify/blueprints/${encodeURIComponent(blueprintId)}/print_providers/${encodeURIComponent(providerId)}/variants`),

        // Variant print area (derived from variants.json)
        getVariantPrintArea: (blueprintId, providerId, variantId) =>
            getJson(`/api/printify/blueprints/${encodeURIComponent(blueprintId)}/print_providers/${encodeURIComponent(providerId)}/variants/${encodeURIComponent(variantId)}/print_area`),

        // Providers with shipping (if needed on details page)
        getProvidersWithShipping: (blueprintId) =>
            getJson(`/api/printify/blueprints/${encodeURIComponent(blueprintId)}/print_providers_with_shipping`),
    }), [])
    
    return (
        <AppContext.Provider value={{ api }}>
            {props.children}
        </AppContext.Provider>
    )
}


export default AppState