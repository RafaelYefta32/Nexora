package controllers

import (
	"time"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"net/http"
	"github.com/gin-gonic/gin"
)


func GetNotes(c *gin.Context){
	var notes []models.Note

	if err := config.DB.Where("deleted = false").Find(&notes).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

func CreateNote(c *gin.Context){

	var note models.Note

	if err := c.ShouldBindJSON(&note); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Create(&note).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}
	
	c.JSON(http.StatusCreated, gin.H{
		"message": "Note berhasil dibuat",
		"note":    note,
	})
}

func MoveToTrash(c *gin.Context){
	var note models.Note
	paramsId := c.Param("id")

	if err := c.ShouldBindJSON(&note); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&note).Where("id = ?", paramsId).Updates(map[string]interface{}{
        "deleted": true,
        "deleted_at": time.Now(),
    })
	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dihapus",
		"note": note,
	})
}

func